/**
 * Findings for a server with no model.
 *
 * The test server connects no model, so a check made in it holds no findings, and that is tested as it is. A test that needs
 * findings (decisions, Undo, the issue draft, the day report) takes the server's own record of a sample photograph and has the
 * answers of a fixture written into it. Every later request is the real server working on that record. The record names the
 * fixture as the model that answered: `e2e-fixture`.
 *
 * Only types come from the product here, with one exception: `seedUnitCheck` completes a stored unit check the way the server
 * does when a model has read the plate, and so uses the product's own shared rules (`readPlate`, `decideUnit`, `proposalsFor`) on a
 * plate reading written by hand (`shared/unit/replies.ts`). Values the tests may compare against are typed out in the fixtures and
 * held equal to the product by `e2e/static-check.ts`.
 */
import { readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { type APIRequestContext, type Page, type Route, expect } from '@playwright/test';
import type { CheckRun } from '../shared/api';
import type { Direction, Finding, FindingStatus, SecondLook, Severity } from '../shared/findings';
import type { Project } from '../shared/types';
import type { BuyerRecords } from '../shared/records';
import { decideUnit } from '../shared/unit/compare';
import { readPlate } from '../shared/unit/plate';
import { proposalsFor } from '../shared/unit/proposals';
import { REPLY_CH01, REPLY_CH02, REPLY_DEVICE, REPLY_HIDDEN, REPLY_SIZE, type PlateReply } from '../shared/unit/replies';
import type { UnitCheck, UnitOutcome } from '../shared/unit/types';
import { DATA_DIR, DEMO, FIXTURE_MODEL, PLANT } from './env';
import { newSession, useSession } from './helpers';

export interface Answer {
  status: FindingStatus;
  confidence: number;
  note: string;
  secondLook: SecondLook;
  offsetCm?: number;
  direction?: Direction;
}

export interface AnswerSet {
  name: string;
  /** The sample photograph the check is made from. */
  photo: 'P1' | 'P2' | 'P4';
  /** Answers by element id. Every id here must be in view, or the test stops with a sentence that says so. */
  named: Readonly<Record<string, Answer>>;
  /** The answer for every element in view that `named` does not name. */
  other: Answer;
  /** Severity, reason and standard by `"<kind>/<status>"`: the product's own table, held equal to it by the static check. */
  table: Readonly<Record<string, { severity: Severity; why: string; reference: string }>>;
  /** Fields of the check itself, such as `modelFailures` or `firstLooks`. `warnings` are added after the ones the server wrote. */
  record?: Partial<CheckRun>;
}

interface ProjectElement {
  id: string;
  kind: Finding['kind'];
  label: string;
}

/** The sample project's elements by id, as the server holds them. */
async function elementsOf(request: APIRequestContext, projectId: string): Promise<Map<string, ProjectElement>> {
  const res = await request.get(`/api/projects/${projectId}`);
  expect(res.status(), `GET /api/projects/${projectId}`).toBe(200);
  const project = (await res.json()) as { elements: ProjectElement[] };
  return new Map(project.elements.map((e) => [e.id, e]));
}

/**
 * Writes the answers of `set` into the stored record of `run`: one finding per mark, in the order of the marks, the model named
 * `e2e-fixture`. The path, the file name and the JSON are the store's (`FileStore.saveRun`: `runs/<session>/<id>.json`, written
 * to a temporary file and renamed). No `handoff` and no `decision` are written: the server works the hand-off out again on every
 * reply. Returns what the server now answers for the check.
 */
async function complete(request: APIRequestContext, session: string, run: CheckRun, set: AnswerSet): Promise<CheckRun> {
  const elements = await elementsOf(request, run.projectId);
  const inView = new Set(run.marks.map((m) => m.elementId));
  const absent = Object.keys(set.named).filter((id) => !inView.has(id));
  if (absent.length > 0) throw new Error(`The fixture "${set.name}" names elements that are not in this view: ${absent.join(', ')}`);

  const findings: Finding[] = [...run.marks]
    .sort((a, b) => a.n - b.n)
    .map((mark) => {
      const element = elements.get(mark.elementId);
      if (!element) throw new Error(`The project ${run.projectId} has no element ${mark.elementId}, which the check marks as number ${mark.n}.`);
      const answer = set.named[mark.elementId] ?? set.other;
      let assessed: { severity: Severity; why: string; reference: string } = { severity: 'none', why: '', reference: '' };
      if (answer.status !== 'as_designed') {
        const key = `${element.kind}/${answer.status}`;
        const row = set.table[key];
        if (!row) throw new Error(`The fixture has no table row for ${key}`);
        assessed = row;
      }
      return {
        n: mark.n,
        elementId: mark.elementId,
        kind: element.kind,
        label: element.label,
        status: answer.status,
        confidence: answer.confidence,
        box: mark.box,
        ...(answer.offsetCm !== undefined ? { offsetCm: answer.offsetCm } : {}),
        ...(answer.direction !== undefined ? { direction: answer.direction } : {}),
        note: answer.note,
        severity: assessed.severity,
        why: assessed.why,
        reference: assessed.reference,
        secondLook: answer.secondLook,
        // the check writes this on every finding a model answered about, and on none it did not
        ...(answer.status !== 'not_assessed' ? { basis: 'seen_by_eye' as const } : {}),
      };
    });

  const file = path.join(DATA_DIR, 'runs', session, `${run.id}.json`);
  const stored = JSON.parse(await readFile(file, 'utf8')) as CheckRun;
  const { warnings: more = [], ...fields } = set.record ?? {};
  const next: CheckRun = { ...stored, ...fields, mode: 'live', model: FIXTURE_MODEL, findings, warnings: [...stored.warnings, ...more] };
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(next));
  await rename(tmp, file);

  const res = await request.get(`/api/checks/${run.id}`, { headers: { 'x-session': session } });
  expect(res.status(), `GET /api/checks/${run.id}`).toBe(200);
  const shown = (await res.json()) as CheckRun;
  expect(shown.findings.length).toBe(run.marks.length);
  return shown;
}

/** A check made from a sample photograph, with the answers of `set` in it. The page holds the session that owns it. */
export async function seedPhotoCheck(page: Page, set: AnswerSet, session?: string): Promise<{ run: CheckRun; session: string }> {
  const id = await useSession(page, session ?? newSession());
  const res = await page.request.post('/api/photo-checks', {
    headers: { 'x-session': id },
    multipart: {
      meta: JSON.stringify({ projectId: DEMO.project }),
      photo: { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: await readFile(path.resolve('examples/photos', `shanti-a-${set.photo}.jpg`)) },
    },
  });
  expect(res.status(), 'POST /api/photo-checks').toBe(201);
  const body = (await res.json()) as { run: CheckRun };
  return { run: await complete(page.request, id, body.run, set), session: id };
}

/** What a route is answered with: the completed check, or a 500 that says why the fixture could not be put in. */
type Reply = { status: number; json: unknown };
const fixtureFailed = (err: unknown): Reply => ({ status: 500, json: { error: 'fixture', message: err instanceof Error ? err.message : String(err) } });

/**
 * The next check this page makes (`POST /api/checks`) is let through to the server and then completed with `set`: the page is
 * answered with what the server now holds. A fixture that does not fit the view answers the page with a 500 that says why.
 *
 * The route stays installed and only the first POST is answered (`used`). It is never taken off inside its own handler: taking a
 * page's route off while a request is held makes Playwright send that request on by itself, and the answer below then fails
 * with "Route is already handled!". The reply is built first and the route is fulfilled exactly once.
 */
export async function answerNextCheck(page: Page, set: AnswerSet): Promise<void> {
  let used = false;
  await page.route('**/api/checks', async (route: Route): Promise<void> => {
    if (used || route.request().method() !== 'POST') {
      await route.fallback();
      return;
    }
    used = true;
    let reply: Reply;
    try {
      const response = await route.fetch();
      expect(response.status(), 'POST /api/checks').toBe(201);
      const run = (await response.json()) as CheckRun;
      const session = route.request().headers()['x-session'];
      if (!session) throw new Error('The check was sent with no x-session header.');
      reply = { status: 201, json: await complete(page.request, session, run, set) };
    } catch (err) {
      reply = fixtureFailed(err);
    }
    await route.fulfill(reply);
  });
}

/** The same for the next photograph the page sends (`POST /api/photo-checks`), whose reply is `{ run, pose }`. */
export async function answerNextPhotoCheck(page: Page, set: AnswerSet): Promise<void> {
  let used = false;
  await page.route('**/api/photo-checks', async (route: Route): Promise<void> => {
    if (used || route.request().method() !== 'POST') {
      await route.fallback();
      return;
    }
    used = true;
    let reply: Reply;
    try {
      const response = await route.fetch();
      expect(response.status(), 'POST /api/photo-checks').toBe(201);
      const body = (await response.json()) as { run: CheckRun };
      const session = route.request().headers()['x-session'];
      if (!session) throw new Error('The photograph was sent with no x-session header.');
      reply = { status: 201, json: { ...body, run: await complete(page.request, session, body.run, set) } };
    } catch (err) {
      reply = fixtureFailed(err);
    }
    await route.fulfill(reply);
  });
}

/** The record as the store holds it on disk, for a test that asserts what a decision or Undo left in it. */
export async function storedRun(session: string, id: string): Promise<CheckRun> {
  return JSON.parse(await readFile(path.join(DATA_DIR, 'runs', session, `${id}.json`), 'utf8')) as CheckRun;
}

/** The number of the mark of an element. Throws when the element is not in view. */
export function numberOf(run: CheckRun, elementId: string): number {
  const mark = run.marks.find((m) => m.elementId === elementId);
  if (!mark) throw new Error(`The element ${elementId} is not in view in check ${run.id}.`);
  return mark.n;
}

/**
 * Which findings need a person, counted here so a test does not read its expectation from the product: a deviation, a finding
 * that cannot be judged and a pass under 0.6 confidence. The not assessed are counted on their own; every other pass is the
 * same as the drawing. The three counts add up to the total.
 */
export function tally(run: CheckRun): { need: number[]; notAssessed: number; same: number; total: number } {
  const need: number[] = [];
  let notAssessed = 0;
  let same = 0;
  for (const f of run.findings) {
    if (f.status === 'not_assessed') notAssessed += 1;
    else if (f.status === 'as_designed' && f.confidence >= 0.6) same += 1;
    else need.push(f.n);
  }
  return { need, notAssessed, same, total: run.findings.length };
}

/**
 * The unit checks a test can reach. Four of them need a plate read by a model, which the test server does not have; the fifth
 * ("no_sheet") needs none: the place cannot be stated and the plate part is what the server stores with no model.
 */
export type UnitSeed = 'right' | 'elsewhere' | 'no_order' | 'cannot_read' | 'no_sheet';

/** The plate readings written by hand (SAMPLE-STORY section 2), and the answer each one must give on the still of CH-01 on pad P-1. */
const PLATES: Record<Exclude<UnitSeed, 'no_sheet'>, { reply: PlateReply; outcome: UnitOutcome }> = {
  // CH-01's own plate, K24-07729, on the pad it is planned for
  right: { reply: REPLY_CH01, outcome: 'right_unit_right_place' },
  // CH-02's plate, K24-07731, on pad P-1: the headline case
  elsewhere: { reply: REPLY_CH02, outcome: 'right_model_planned_elsewhere' },
  // the judge's own device: the model differs from WC-350-A at the last character
  no_order: { reply: REPLY_DEVICE, outcome: 'on_no_order' },
  // the last characters of the serial are covered
  cannot_read: { reply: REPLY_HIDDEN, outcome: 'cannot_read_plate' },
};

const STILLS = { table: 'table-CH-01-on-P-1.jpg', noSheet: 'table-no-sheet.jpg' } as const;

/** The aim point both stills are made for, from the README that sits beside them (`Aim point: 0.3625, 0.4571`). */
export async function stillAim(): Promise<[number, number]> {
  const readme = await readFile(path.resolve('examples/plant-building/README.md'), 'utf8');
  const found = /Aim point: ([0-9.]+), ([0-9.]+)/.exec(readme);
  if (!found) throw new Error('The README of the stills in examples/plant-building gives no aim point.');
  return [Number(found[1]), Number(found[2])];
}

/** The building's bays from its grid lines, as the server works them out for the room a planned pad stands in. */
function baysOf(gridX: number[], gridZ: number[]): { baysX: number[]; baysZ: number[] } {
  const step = (grid: number[]): number[] => grid.slice(1).map((v, i) => v - (grid[i] as number));
  return { baysX: step(gridX), baysZ: step(gridZ) };
}

/**
 * A unit check of the sample job, made through `POST /api/unit-checks` from one of the two checked-in stills of the table
 * (`examples/plant-building/`): the server places the camera and states the place from the still alone, stores the photograph and the
 * record. The test server has no model, so the record holds `plate.status` "not_assessed" with the reason "no_model".
 *
 * For "no_sheet" that is the record the page shows: nothing is added. For the four others the stored file
 * (`DATA_DIR/units/<session>/<id>.json`, written to a temporary file and renamed, as the store does) is completed by hand the way the
 * server finishes a check after the plate was read: a plate part from a hand-written reading through the product's `readPlate`,
 * the answer from its `decideUnit` and the proposals from its `proposalsFor`, under the model name `e2e-fixture`. No plate picture is
 * cut (`images.plate` stays absent, and the page then draws the plate boxes on the photograph). Every later request is the real
 * server working on that record. Returns the record as the server now answers it.
 */
export async function seedUnitCheck(page: Page, what: UnitSeed, session?: string): Promise<{ check: UnitCheck; session: string }> {
  const id = await useSession(page, session ?? newSession());
  const aim = await stillAim();
  const still = await readFile(path.resolve('examples/plant-building', what === 'no_sheet' ? STILLS.noSheet : STILLS.table));
  const made = await page.request.post('/api/unit-checks', {
    headers: { 'x-session': id },
    multipart: {
      meta: JSON.stringify({ projectId: PLANT.project, anchorId: PLANT.sheet, aim, aimAt: 'unit', wait: true }),
      photo: { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: still },
    },
  });
  expect(made.status(), 'POST /api/unit-checks').toBe(201);
  const stored = (await made.json()) as UnitCheck;
  expect(stored.plate, 'with no model the plate part is not assessed').toMatchObject({ status: 'not_assessed', reason: 'no_model' });
  if (what === 'no_sheet') {
    expect(stored.place, 'the still with no floor sheet cannot be placed').toMatchObject({ status: 'cannot_place', reason: 'no_sheet_in_view' });
    return { check: stored, session: id };
  }
  expect(stored.place, 'the still of CH-01 on pad P-1 is placed on pad P-1').toMatchObject({ status: 'placed', pad: { id: 'P-1', level: 3 } });

  const projectRes = await page.request.get(`/api/projects/${PLANT.project}`);
  expect(projectRes.status(), `GET /api/projects/${PLANT.project}`).toBe(200);
  const project = (await projectRes.json()) as Project;
  const recordsRes = await page.request.get(`/api/projects/${PLANT.project}/records`);
  expect(recordsRes.status(), `GET /api/projects/${PLANT.project}/records`).toBe(200);
  const records = ((await recordsRes.json()) as { records: BuyerRecords }).records;
  const equipment = project.equipment;
  if (!equipment) throw new Error(`The project ${PLANT.project} holds no equipment list.`);

  const { reply, outcome } = PLATES[what];
  const plate = readPlate(reply, REPLY_SIZE);
  const decided = decideUnit({ place: stored.place, plate, ...(stored.planned ? { planned: stored.planned } : {}), records, equipment, spec: baysOf(project.gridX, project.gridZ) });
  expect(decided.outcome, `the hand-written reading "${what}" gives the answer the story says`).toBe(outcome);

  const finished: UnitCheck = {
    ...stored,
    mode: 'live',
    model: FIXTURE_MODEL,
    plate: decided.compared.length > 0 ? { ...plate, basis: 'text_matched_exactly' } : plate,
    outcome: decided.outcome,
    candidates: decided.candidates,
    compared: decided.compared,
    nearest: decided.nearest,
  };
  if (decided.why !== undefined) finished.why = decided.why;
  if (decided.unit !== undefined) finished.unit = decided.unit;
  if (decided.unitRecords !== undefined) finished.unitRecords = decided.unitRecords;
  if (decided.submittalApproved !== undefined) finished.submittalApproved = decided.submittalApproved;
  finished.proposals = proposalsFor(finished, records, equipment, []);
  finished.withdrew = [];

  const file = path.join(DATA_DIR, 'units', id, `${stored.id}.json`);
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(finished));
  await rename(tmp, file);

  const res = await page.request.get(`/api/unit-checks/${stored.id}`, { headers: { 'x-session': id } });
  expect(res.status(), `GET /api/unit-checks/${stored.id}`).toBe(200);
  const shown = (await res.json()) as UnitCheck;
  expect(shown.outcome).toBe(outcome);
  return { check: shown, session: id };
}
