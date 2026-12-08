// The runner's loop (measurement.md, section 3): each case still to do is asked once, turned into a row by the
// scorers, and the result file is written before the next case is asked. Nothing is held in memory past a case.
import { readFile } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import type { CheckRun } from '../shared/api.js';
import type { Place, PlaceAnswer } from '../shared/place/place.js';
import { jobProject } from '../shared/place/job.js';
import { SAMPLE_JOB } from '../shared/place/sample.js';
import { floorSheetPrint, type FloorSheetPrint } from '../shared/place/sheet.js';
import type { Asked } from './ask/asker.js';
import type { Case, PlacementCase, StructureCase } from './core/case.js';
import { countPlacement, distanceMm, statedPlace } from './core/place.js';
import { countPlate, matchedRecord, shownCharacters, type PlateAnswer } from './core/plate.js';
import type { BrokeRow, CaseRow, PlacementRow, PlateRow, ResultFile, StopWhy, StructureRow } from './core/result.js';
import { scoreStructureView } from './core/structure.js';
import { picturePath } from './io/cases.js';
import { RESULTS_DIR, saveRaw, saveResult } from './io/results.js';
import { prepareRun, type RunDeps, type RunOptions } from './runner.js';

const round1 = (v: number): number => Math.round(v * 10) / 10;

let sheetPrint: FloorSheetPrint | undefined;

/** The print of the sample job's floor sheet, which the rendered cases are written against; built once. */
function floorPrint(): FloorSheetPrint {
  if (sheetPrint === undefined) {
    const project = jobProject(SAMPLE_JOB);
    const anchor = project.anchors.find((a) => a.floor !== undefined);
    if (anchor === undefined) throw new Error('The sample job has no floor sheet.');
    sheetPrint = floorSheetPrint(project, anchor);
  }
  return sheetPrint;
}

type Base = { id: string; at: string; seconds: number };
type Broke = Extract<Asked<unknown>, { kind: 'broke' }>;

function brokeRow(base: Base, asked: Broke, truePlace?: string): BrokeRow {
  return {
    ...base,
    kind: 'broke',
    ...(asked.httpStatus !== undefined ? { httpStatus: asked.httpStatus } : {}),
    ...(asked.error !== undefined ? { error: asked.error } : {}),
    message: asked.message,
    ...(truePlace !== undefined ? { true_place: truePlace } : {}),
  };
}

function structureRow(base: Base, c: StructureCase, run: CheckRun): StructureRow | BrokeRow {
  if (run.mode !== 'live') return { ...base, kind: 'broke', message: 'The build answered with no model.' };
  const score = scoreStructureView(run.findings);
  return {
    ...base,
    kind: 'structure',
    view: c.view,
    runId: run.id,
    model: run.model,
    calls: run.usage.calls,
    costInr: run.costInr,
    serverMs: run.durationMs,
    elements: run.findings.length,
    sound: score.sound,
    planted: score.planted,
    falseAlarms: score.falseAlarms,
    plantedNotInCheck: score.plantedNotInCheck,
    warnings: run.warnings.length,
  };
}

function placementRow(
  base: Base,
  c: PlacementCase,
  place: Place,
): PlacementRow {
  const stated = statedPlace(place);
  const spot = place.status === 'placed' ? place.spotOnSheetMm : undefined;
  const margin = place.margin?.m;
  return {
    ...base,
    kind: 'place',
    true_place: c.true_place,
    status: place.status,
    ...(stated !== undefined ? { stated } : {}),
    ...(place.status === 'cannot_place' ? { reason: place.reason } : {}),
    ...(place.status === 'cannot_place' && place.detail !== undefined ? { detail: place.detail } : {}),
    ...(spot !== undefined ? { spotOnSheetMm: spot } : {}),
    ...(stated !== undefined && spot !== undefined && c.true_spot_mm !== undefined
      ? { distanceMm: distanceMm(floorPrint(), c.true_spot_mm, spot) }
      : {}),
    ...(margin !== undefined ? { marginM: margin } : {}),
    count: countPlacement(c.true_place, place),
  };
}

function plateTruth(c: PlacementCase): NonNullable<PlacementCase['plate']> {
  if (c.plate === undefined) throw new Error(`${c.id} has no plate truth, and a plate case cannot be scored without it.`);
  return c.plate;
}

function plateRow(base: Base, c: PlacementCase, a: PlateAnswer): PlateRow {
  const truth = plateTruth(c);
  const matched = matchedRecord(a);
  return {
    ...base,
    kind: 'plate',
    plate_kind: truth.kind,
    true_record: truth.true_record,
    ...(a.plate?.status !== undefined ? { status: a.plate.status } : {}),
    ...(matched !== undefined ? { matched } : {}),
    shown: shownCharacters(a),
    ...(a.plate?.reason ? { reason: a.plate.reason } : {}),
    ...(a.model ? { model: a.model } : {}),
    ...(typeof a.model_calls === 'number' ? { calls: a.model_calls } : {}),
    ...(typeof a.cost_inr === 'number' ? { costInr: a.cost_inr } : {}),
    count: countPlate({ text: truth.text, true_record: truth.true_record }, a),
  };
}

function brokenPlateRow(base: Base, c: PlacementCase, asked: Broke): PlateRow {
  const truth = plateTruth(c);
  return {
    ...base,
    kind: 'plate',
    plate_kind: truth.kind,
    true_record: truth.true_record,
    shown: [],
    error: asked.error !== undefined ? `${asked.error}: ${asked.message}` : asked.message,
    count: 'no_answer',
  };
}

function describe(row: CaseRow): string {
  switch (row.kind) {
    case 'structure':
      return `${row.planted.filter((d) => d.count === 'caught').length} of ${row.planted.length} planted caught, ${row.falseAlarms.length} false alarms`;
    case 'place':
    case 'plate':
      return row.count;
    case 'broke':
      return `broke${row.error !== undefined ? ` (${row.error})` : ''}`;
  }
}

type Settled = { kind: 'stop'; why: Exclude<StopWhy, 'done' | 'limit'>; message: string } | { kind: 'row'; row: CaseRow; raw: unknown };

/** Ask the build one case and turn what it says into a row, or say that it could not be asked. */
async function settle(c: Case, picture: Buffer, plates: boolean, deps: RunDeps, now: () => string): Promise<Settled> {
  const row = (result: { seconds: number }): Base => ({ id: c.id, at: now(), seconds: round1(result.seconds) });
  if (c.set === 'S1') {
    const result = await deps.asker.structure(picture);
    if (result.kind === 'stop') return result;
    if (result.kind === 'broke') return { kind: 'row', row: brokeRow(row(result), result), raw: result };
    return { kind: 'row', row: structureRow(row(result), c, result.value), raw: result.raw };
  }
  if (plates) {
    const result = await deps.asker.plate(picture);
    if (result.kind === 'stop') return result;
    if (result.kind === 'broke') return { kind: 'row', row: brokenPlateRow(row(result), c, result), raw: result };
    return { kind: 'row', row: plateRow(row(result), c, result.value), raw: result.raw };
  }
  const result = await deps.asker.place(picture, c.aim);
  if (result.kind === 'stop') return result;
  if (result.kind === 'broke') return { kind: 'row', row: brokeRow(row(result), result, c.true_place), raw: result };
  return { kind: 'row', row: placementRow(row(result), c, result.value.place), raw: result.raw };
}

/**
 * Asks every case that is still to do, once. The file on disk is the record: it is written after each case and
 * before the next request, so a crash leaves the cases answered so far, and a second run asks only the rest.
 */
export async function runSet(options: RunOptions, deps: RunDeps): Promise<{ file: ResultFile; path: string; stopped: StopWhy }> {
  const prepared = await prepareRun(options, deps);
  const { file, path, todo } = prepared;
  if (prepared.finished !== undefined) return { file, path, stopped: prepared.finished };

  const session = file.sessions[file.sessions.length - 1];
  if (session === undefined) throw new Error('The run has no session.');
  const resultsDir = join(options.root, RESULTS_DIR);
  const plates = file.set === 'S3-plates';
  let asked = 0;
  let stopped: StopWhy = 'done';

  for (const c of todo) {
    if (options.limit !== undefined && asked >= options.limit) {
      stopped = 'limit';
      session.stopped = { why: 'limit', message: `The limit of ${options.limit} cases was reached.` };
      break;
    }
    const picture = picturePath(prepared.dir, c, plates ? 'plate' : 'still');
    const bytes = await readFile(isAbsolute(picture) ? picture : join(options.root, picture));

    const settled = await settle(c, bytes, plates, deps, () => deps.now().toISOString());
    if (settled.kind === 'stop') {
      stopped = settled.why;
      session.endedAt = deps.now().toISOString();
      session.stopped = { why: settled.why, message: settled.message, at: c.id };
      await saveResult(resultsDir, file);
      return { file, path, stopped };
    }
    asked += 1;
    await saveRaw(resultsDir, file, c.id, settled.raw);
    const row = settled.row;
    file.cases.push(row);
    session.endedAt = deps.now().toISOString();
    await saveResult(resultsDir, file);
    deps.log(`${c.id} ${describe(row)}`);
  }

  if (stopped === 'done') session.stopped = { why: 'done', message: 'Every case to do was asked.' };
  session.endedAt = deps.now().toISOString();
  await saveResult(resultsDir, file);
  return { file, path, stopped };
}
