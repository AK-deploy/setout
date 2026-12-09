/**
 * Findings for a server with no model.
 *
 * The test server connects no model, so a check made in it holds no findings, and that is tested as it is. A test that needs
 * findings (decisions, Undo, the issue draft, the day report) takes the server's own record of a sample photograph and has the
 * answers of a fixture written into it. Every later request is the real server working on that record. The record names the
 * fixture as the model that answered: `e2e-fixture`.
 *
 * Only types come from the product here. Values the tests may compare against are typed out in the fixtures and held equal to the
 * product by `e2e/static-check.ts`.
 */
import { randomUUID } from 'node:crypto';
import { readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { type APIRequestContext, type Page, type Route, expect } from '@playwright/test';
import type { CheckRun } from '../shared/api';
import type { Direction, Finding, FindingStatus, SecondLook, Severity } from '../shared/findings';
import { DATA_DIR, DEMO, FIXTURE_MODEL, STORAGE } from './env';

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

/** A session id as the browser makes one: 16 to 64 characters of letters, digits, underscore and hyphen. */
export function newSession(): string {
  return randomUUID();
}

/** Puts a session in the page before any script of the page runs, under the key the product reads. */
export async function useSession(page: Page, id: string = newSession()): Promise<string> {
  await page.addInitScript(
    ([key, value]) => {
      try {
        localStorage.setItem(key as string, value as string);
      } catch {
        /* private mode: the page then makes a session of its own and the seeded check is not in it */
      }
    },
    [STORAGE.session, id],
  );
  return id;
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

/**
 * The next check this page makes (`POST /api/checks`) is let through to the server and then completed with `set`: the page is
 * answered with what the server now holds. A fixture that does not fit the view answers the page with a 500 that says why.
 */
export async function answerNextCheck(page: Page, set: AnswerSet): Promise<void> {
  const pattern = '**/api/checks';
  const handler = async (route: Route): Promise<void> => {
    if (route.request().method() !== 'POST') {
      await route.continue();
      return;
    }
    await page.unroute(pattern, handler);
    try {
      const response = await route.fetch();
      expect(response.status(), 'POST /api/checks').toBe(201);
      const run = (await response.json()) as CheckRun;
      const session = route.request().headers()['x-session'];
      if (!session) throw new Error('The check was sent with no x-session header.');
      await route.fulfill({ status: 201, json: await complete(page.request, session, run, set) });
    } catch (err) {
      await route.fulfill({ status: 500, json: { error: 'fixture', message: err instanceof Error ? err.message : String(err) } });
    }
  };
  await page.route(pattern, handler);
}

/** The same for the next photograph the page sends (`POST /api/photo-checks`), whose reply is `{ run, pose }`. */
export async function answerNextPhotoCheck(page: Page, set: AnswerSet): Promise<void> {
  const pattern = '**/api/photo-checks';
  const handler = async (route: Route): Promise<void> => {
    if (route.request().method() !== 'POST') {
      await route.continue();
      return;
    }
    await page.unroute(pattern, handler);
    try {
      const response = await route.fetch();
      expect(response.status(), 'POST /api/photo-checks').toBe(201);
      const body = (await response.json()) as { run: CheckRun };
      const session = route.request().headers()['x-session'];
      if (!session) throw new Error('The photograph was sent with no x-session header.');
      await route.fulfill({ status: 201, json: { ...body, run: await complete(page.request, session, body.run, set) } });
    } catch (err) {
      await route.fulfill({ status: 500, json: { error: 'fixture', message: err instanceof Error ? err.message : String(err) } });
    }
  };
  await page.route(pattern, handler);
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
