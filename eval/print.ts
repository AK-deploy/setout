// What the command prints for one result file (measurement.md, sections 3 and 5): plain English lines for a terminal.
// Every count is worked out from the rows of the one file, with its range. Pure text: nothing is read or written here.
import { countRange, rangeText } from './core/stats.js';
import type { ResultFile } from './core/result.js';
import { INSIDE_SECONDS } from './core/structure.js';
import { modelsOf, notRun, tallyPlacement, tallyPlates, tallyStructure, type PlacementTally, type PlateTally } from './core/tally.js';

const SHORT_COMMIT = 7;

/** `k of n <what> (range)`: the count is never printed without its range. */
function counted(k: number, n: number, what: string): string {
  return `${k} of ${n} ${what} (${rangeText(countRange(k, n))})`;
}

function oneDecimal(value: number): string {
  return value.toFixed(1);
}

function placementCounts(t: PlacementTally, rightLabel?: string): string[] {
  return [
    ...(rightLabel === undefined ? [] : [`${rightLabel}: ${counted(t.right, t.answered, 'answered')}`]),
    `Wrong pad stated: ${counted(t.wrong, t.answered, 'answered')}`,
    `Cannot place: ${counted(t.cannotPlace, t.cases, 'cases')}`,
  ];
}

function placementLines(file: ResultFile): string[] {
  const t = tallyPlacement(file.cases);
  const lines = [`Right place ${t.right}, wrong pad stated ${t.wrong}, Cannot place ${t.cannotPlace}, broke ${t.broke}`, ...placementCounts(t)];
  if (file.set === 'S3') {
    if (t.medianMm !== undefined && t.p95Mm !== undefined) {
      lines.push(
        `Distance from the true spot: median ${Math.round(t.medianMm)} mm, 95th percentile ${Math.round(t.p95Mm)} mm, ${t.distances.length} answered`,
      );
    } else {
      lines.push('Distance from the true spot: no answered case carries a spot');
    }
  }
  lines.push('Cases whose true place is a pad:', ...placementCounts(tallyPlacement(file.cases, 'pads'), 'Right pad'));
  return lines;
}

function structureLines(file: ResultFile): string[] {
  const t = tallyStructure(file.cases);
  const lines = [
    `Planted defects: ${t.planted} in ${t.views} views`,
    `Passed wrongly: ${counted(t.passedWrongly, t.planted, 'planted defects')}`,
    `Caught ${t.caught}, handed to a person ${t.handed}, not checked ${t.notChecked}, not assessed ${t.notAssessed}`,
    `False alarms: ${counted(t.falseAlarms, t.sound, 'elements with no planted defect')}`,
    `Inside ${INSIDE_SECONDS} s: ${t.inside} of ${t.views} views`,
  ];
  for (const row of file.cases) {
    if (row.kind !== 'structure') continue;
    lines.push(`${row.id}: ${oneDecimal(row.seconds)} s, ₹${row.costInr.toFixed(2)}, ${row.calls} model calls, ${row.model}`);
  }
  return lines;
}

function plateLine(label: string, t: PlateTally): string {
  const seconds = t.medianSeconds === undefined ? 'median time not measured' : `median ${oneDecimal(t.medianSeconds)} s`;
  const inr = t.medianInr === undefined ? 'cost not recorded' : `median ₹${t.medianInr.toFixed(2)} a plate`;
  return `${label}: right ${t.right}, wrong ${t.wrong}, refused ${t.refused}, no answer ${t.noAnswer}, of ${t.cases}; ${seconds}, ${inr}`;
}

function plateLines(file: ResultFile): string[] {
  // Printed and household plates are two lines. They are never added together.
  return [plateLine('Printed plates', tallyPlates(file.cases, 'printed')), plateLine('Household plates', tallyPlates(file.cases, 'household'))];
}

export function tallyLines(file: ResultFile): string[] {
  const head = `${file.build.id} ${file.build.commit.slice(0, SHORT_COMMIT)}, ${file.set}, ${file.half}, ${file.cases.length} of ${file.planned.length} cases run`;
  if (!file.canAsk) return [head, `Could not be asked: ${file.cannotAskWhy ?? 'no reason was recorded'}`];

  const lines = [head];
  if (file.set === 'S1') lines.push(...structureLines(file));
  else if (file.set === 'S3-plates') lines.push(...plateLines(file));
  else lines.push(...placementLines(file));

  const models = modelsOf(file);
  if (models.length > 0) lines.push(`Model: ${models.join(', ')}`);
  const broke = file.cases.flatMap((row) => (row.kind === 'broke' ? [`${row.id} (${row.message})`] : []));
  if (broke.length > 0) lines.push(`Broke: ${broke.join('; ')}`);
  if (file.excluded.length > 0) lines.push(`Seen early, not counted: ${file.excluded.map((e) => `${e.id} (${e.reason})`).join('; ')}`);
  const left = notRun(file);
  if (left.length > 0) lines.push(`Not run: ${left.join(', ')}`);
  return lines;
}
