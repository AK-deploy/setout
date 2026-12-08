import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { jobProject } from '../shared/place/job.js';
import type { PlaceAnswer } from '../shared/place/place.js';
import { SAMPLE_JOB } from '../shared/place/sample.js';
import { floorSheetPrint } from '../shared/place/sheet.js';
import type { Asked, Asker } from './ask/asker.js';
import { ON_NO_ORDER } from './core/case.js';
import { codeMmFromOutlineMm } from './core/place.js';
import type { PlateAnswer } from './core/plate.js';
import { loadResult } from './io/results.js';
import { runSet } from './loop.js';
import type { RunDeps, RunOptions } from './runner.js';

const run = promisify(execFile);

let root: string;

async function git(...args: string[]): Promise<string> {
  return (await run('git', ['-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args], { cwd: root })).stdout;
}

async function put(path: string, content: unknown): Promise<void> {
  const full = join(root, path);
  await mkdir(dirname(full), { recursive: true });
  await writeFile(full, typeof content === 'string' ? content : JSON.stringify(content));
}

const RENDER = {
  seed: 1,
  group: 'planned',
  box: { label: 'CH-02', size: [1, 1, 1], x: 0, z: 0, alongZ: false },
  view: { onTableM: 1, elevationDeg: 40, azimuthDeg: 0, rollDeg: 0, width: 800, height: 600, focal35: 26 },
};
const S2 = (id: string, truePlace = 'P-1') => ({ id, unit: 'CH-02', true_place: truePlace, true_spot_mm: [69, 63], render: RENDER });
const PRINTED = ['WC-350-A', 'K24-07731'];
const S3 = (id: string, household = false) => ({
  id,
  unit: household ? 'none' : 'CH-02',
  true_place: 'P-1',
  true_spot_mm: [69, 63],
  plate_text: PRINTED,
  plate_text_again: PRINTED,
  plate_kind: household ? 'household' : 'printed',
  true_record: household ? ON_NO_ORDER : 'PO 1045 line 3, CH-02',
});

async function putCase(id: string, body: unknown, both = false): Promise<void> {
  await put(`eval/cases/open/${id}.json`, body);
  await put(`eval/cases/open/${id}.jpg`, `picture ${id}`);
  if (both) await put(`eval/cases/open/${id}-plate.jpg`, `picture ${id}`);
}

const LIVE = { version: '1', mode: 'live', model: 'model-a' };

const placed = (over: Record<string, unknown> = {}): PlaceAnswer => ({
  projectId: 'p',
  projectName: 'P',
  sample: true,
  modelCalls: 0,
  place: { status: 'placed', basis: 'placed_by_geometry', sheet: 'F1', level: 1, aimAt: 'unit', pad: { id: 'P-1', level: 1 }, ...over },
});
const cannot: PlaceAnswer = {
  projectId: 'p',
  projectName: 'P',
  sample: true,
  modelCalls: 0,
  place: { status: 'cannot_place', reason: 'code_covered', detail: 'no_code' },
};

type Reply<T> = Asked<T> | Error;
type Replies = { place?: Record<string, Reply<PlaceAnswer>>; plate?: Record<string, Reply<PlateAnswer>> };

/** What the fake build says is chosen by the picture it is sent: every picture's bytes name its case. */
function fakeAsker(replies: Replies): Asker & { asked: string[] } {
  const asked: string[] = [];
  const idOf = (picture: Buffer) => picture.toString().replace('picture ', '');
  const answer = async <T>(table: Record<string, Reply<T>> | undefined, picture: Buffer): Promise<Asked<T>> => {
    const id = idOf(picture);
    asked.push(id);
    const reply = table?.[id];
    if (reply === undefined) throw new Error(`No reply was written for ${id}.`);
    if (reply instanceof Error) throw reply;
    return reply;
  };
  return {
    asked,
    health: async () => LIVE,
    canAskPlace: async () => ({ can: true }),
    canAskPlate: async () => ({ can: true }),
    structure: async () => {
      throw new Error('structure is not asked here.');
    },
    place: (picture) => answer(replies.place, picture),
    plate: (picture) => answer(replies.plate, picture),
    close: async () => {},
  };
}

const ok = <T>(value: T, seconds = 1.24): Asked<T> => ({ kind: 'answer', value, raw: { answer: value }, seconds });
const broke: Asked<never> = { kind: 'broke', seconds: 2, httpStatus: 422, error: 'bad_photo', message: 'The picture is not usable.' };

const NOW = new Date('2026-12-11T09:00:00.000Z');

function deps(asker: Asker): RunDeps & { lines: string[] } {
  const lines: string[] = [];
  return { asker, now: () => NOW, log: (line) => lines.push(line), lines };
}

function options(over: Partial<RunOptions> = {}): RunOptions {
  return { build: 'working', set: 'S2', part: 'place', half: 'open', url: 'http://localhost:1', only: [], root, ...over };
}

async function names(dir: string): Promise<string[]> {
  try {
    return (await readdir(join(root, dir))).sort();
  } catch {
    return [];
  }
}

const RESULT = 'eval/results/working.S2.open.json';

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'loop-'));
  await git('init', '-q');
  await git('config', 'user.email', 'a@example.test');
  await git('config', 'user.name', 'A');
  await put('README.md', 'x\n');
  await git('add', '-A');
  await git('commit', '-q', '-m', 'first');
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

async function fourPlacements(): Promise<void> {
  for (const id of ['S2-001', 'S2-004', 'S2-005', 'S2-008']) await putCase(id, S2(id));
}

describe('the runner loop', () => {
  it('runs every open case once and files each', async () => {
    await fourPlacements();
    const asker = fakeAsker({
      place: {
        'S2-001': ok(placed()),
        'S2-004': ok(placed({ pad: undefined })),
        'S2-005': ok(cannot),
        'S2-008': broke,
      },
    });
    const d = deps(asker);
    const result = await runSet(options(), d);
    expect(result.stopped).toBe('done');
    expect(asker.asked).toEqual(['S2-001', 'S2-004', 'S2-005', 'S2-008']);

    const saved = await loadResult(join(root, RESULT));
    expect(saved?.cases.map((c) => [c.id, c.kind, 'count' in c ? c.count : undefined])).toEqual([
      ['S2-001', 'place', 'right'],
      ['S2-004', 'place', 'wrong'],
      ['S2-005', 'place', 'cannot_place'],
      ['S2-008', 'broke', undefined],
    ]);
    expect(saved?.cases[0]).toMatchObject({ stated: 'P-1', seconds: 1.2, at: NOW.toISOString() });
    expect(saved?.cases[1]).toMatchObject({ stated: 'none' });
    expect(saved?.cases[2]).toMatchObject({ status: 'cannot_place', reason: 'code_covered', detail: 'no_code' });
    expect(saved?.cases[3]).toEqual({
      kind: 'broke',
      id: 'S2-008',
      at: NOW.toISOString(),
      seconds: 2,
      httpStatus: 422,
      error: 'bad_photo',
      message: 'The picture is not usable.',
      true_place: 'P-1',
    });
    expect(saved?.sessions).toHaveLength(1);
    expect(saved?.sessions[0]?.stopped).toMatchObject({ why: 'done' });
    expect(await names('eval/results/raw/working.S2.open')).toEqual(['S2-001.json', 'S2-004.json', 'S2-005.json', 'S2-008.json']);
    expect(d.lines.filter((l) => l.startsWith('S2-'))).toEqual(['S2-001 right', 'S2-004 wrong', 'S2-005 cannot_place', 'S2-008 broke (bad_photo)']);
  });

  it('writes the file after every case', async () => {
    await fourPlacements();
    const asker = fakeAsker({
      place: { 'S2-001': ok(placed()), 'S2-004': ok(placed()), 'S2-005': new Error('The runner crashed.') },
    });
    await expect(runSet(options(), deps(asker))).rejects.toThrow('The runner crashed.');
    const saved = await loadResult(join(root, RESULT));
    expect(saved?.cases.map((c) => c.id)).toEqual(['S2-001', 'S2-004']);
  });

  it('resumes where it stopped and asks no case twice', async () => {
    await fourPlacements();
    const stop = { kind: 'stop', why: 'model_busy', message: 'The model is busy.' } as const;
    const first = fakeAsker({ place: { 'S2-001': ok(placed()), 'S2-004': ok(placed()), 'S2-005': stop } });
    const one = await runSet(options(), deps(first));
    expect(one.stopped).toBe('model_busy');
    expect(first.asked).toEqual(['S2-001', 'S2-004', 'S2-005']);
    const mid = await loadResult(join(root, RESULT));
    expect(mid?.cases.map((c) => c.id)).toEqual(['S2-001', 'S2-004']);
    expect(mid?.sessions[0]?.stopped).toEqual({ why: 'model_busy', message: 'The model is busy.', at: 'S2-005' });
    expect(await names('eval/results/raw/working.S2.open')).toEqual(['S2-001.json', 'S2-004.json']);

    const second = fakeAsker({ place: { 'S2-005': ok(cannot), 'S2-008': ok(placed()) } });
    const two = await runSet(options(), deps(second));
    expect(two.stopped).toBe('done');
    expect(second.asked).toEqual(['S2-005', 'S2-008']);
    const saved = await loadResult(join(root, RESULT));
    expect(saved?.sessions).toHaveLength(2);
    expect(saved?.cases.map((c) => c.id)).toEqual(['S2-001', 'S2-004', 'S2-005', 'S2-008']);

    // Everything is recorded: a third run asks nothing.
    const third = fakeAsker({});
    expect((await runSet(options(), deps(third))).stopped).toBe('done');
    expect(third.asked).toEqual([]);
  });

  it('stops at the limit', async () => {
    await fourPlacements();
    const replies = { 'S2-001': ok(placed()), 'S2-004': ok(placed()), 'S2-005': ok(cannot), 'S2-008': ok(placed()) };
    const first = fakeAsker({ place: replies });
    const one = await runSet(options({ limit: 2 }), deps(first));
    expect(one.stopped).toBe('limit');
    expect(first.asked).toEqual(['S2-001', 'S2-004']);
    expect((await loadResult(join(root, RESULT)))?.cases).toHaveLength(2);

    const second = fakeAsker({ place: replies });
    const two = await runSet(options({ limit: 2 }), deps(second));
    expect(two.stopped).toBe('done');
    expect(second.asked).toEqual(['S2-005', 'S2-008']);
    expect((await loadResult(join(root, RESULT)))?.cases).toHaveLength(4);
  });

  it('files a broken plate as no answer', async () => {
    await putCase('S3-001', S3('S3-001'), true);
    const asker = fakeAsker({ plate: { 'S3-001': broke } });
    const result = await runSet(options({ set: 'S3', part: 'plates' }), deps(asker));
    expect(result.stopped).toBe('done');
    const saved = await loadResult(join(root, 'eval/results/working.S3-plates.open.json'));
    expect(saved?.cases).toEqual([
      {
        kind: 'plate',
        id: 'S3-001',
        at: NOW.toISOString(),
        seconds: 2,
        plate_kind: 'printed',
        true_record: 'PO 1045 line 3, CH-02',
        shown: [],
        error: 'bad_photo: The picture is not usable.',
        count: 'no_answer',
      },
    ]);
  });

  it('files a plate that was read', async () => {
    await putCase('S3-001', S3('S3-001'), true);
    const answer: PlateAnswer = {
      plate: { status: 'read', model_text: 'WC-350-A', serial_text: 'K24-07731' },
      unit: { tag: 'CH-02' },
      records: { order_line: 'PO 1045 line 3' },
      model: 'model-a',
      model_calls: 1,
      cost_inr: 2.5,
    };
    await runSet(options({ set: 'S3', part: 'plates' }), deps(fakeAsker({ plate: { 'S3-001': ok(answer) } })));
    const saved = await loadResult(join(root, 'eval/results/working.S3-plates.open.json'));
    expect(saved?.cases[0]).toMatchObject({
      kind: 'plate',
      status: 'read',
      matched: 'PO 1045 line 3, CH-02',
      shown: ['WC-350-A', 'K24-07731'],
      model: 'model-a',
      calls: 1,
      costInr: 2.5,
      count: 'right',
    });
  });

  it('measures the distance on the table', async () => {
    await putCase('S2-001', S2('S2-001'));
    const project = jobProject(SAMPLE_JOB);
    const anchor = project.anchors.find((a) => a.floor !== undefined);
    if (anchor === undefined) throw new Error('no floor sheet');
    const [x, y] = codeMmFromOutlineMm(floorSheetPrint(project, anchor), [69, 63]);
    const answer = placed({ spotOnSheetMm: [x + 3, y + 4], margin: { m: 0.1 } });
    await runSet(options(), deps(fakeAsker({ place: { 'S2-001': ok(answer) } })));
    const saved = await loadResult(join(root, RESULT));
    expect(saved?.cases[0]).toMatchObject({ count: 'right', distanceMm: 5, marginM: 0.1 });
    expect(JSON.parse(await readFile(join(root, 'eval/results/raw/working.S2.open/S2-001.json'), 'utf8')).answer.place.status).toBe('placed');
  });
});
