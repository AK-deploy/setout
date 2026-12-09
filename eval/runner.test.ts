import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Asked, Asker, Can } from './ask/asker.js';
import { ON_NO_ORDER, SEAL_RULE } from './core/case.js';
import { SealFileSchema } from './core/seal.js';
import { notRun } from './core/tally.js';
import { loadResult, saveResult } from './io/results.js';
import { MANIFEST, SEAL_FILE, manifestText, sha256 } from './io/seal.js';
import { RunRefused, prepareRun, sealedGuard, type RunDeps, type RunOptions } from './runner.js';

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

async function commit(message: string): Promise<void> {
  await git('add', '-A');
  await git('commit', '-q', '-m', message);
}

const RENDER = {
  seed: 1,
  group: 'planned',
  box: { label: 'CH-02', size: [1, 1, 1], x: 0, z: 0, alongZ: false },
  view: { onTableM: 1, elevationDeg: 40, azimuthDeg: 0, rollDeg: 0, width: 800, height: 600, focal35: 26 },
};
const S2 = (id: string) => ({ id, unit: 'CH-02', true_place: 'P-1', true_spot_mm: [69, 63], render: RENDER });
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

async function putCase(dir: string, id: string, body: unknown, pictures: 'still' | 'both' | 'none' = 'still'): Promise<void> {
  await put(`${dir}/${id}.json`, body);
  if (pictures !== 'none') await put(`${dir}/${id}.jpg`, `picture ${id}`);
  if (pictures === 'both') await put(`${dir}/${id}-plate.jpg`, `plate ${id}`);
}

interface Script {
  /** The commit the server says it runs; absent for a server that does not say. */
  commit?: string;
  health?: Awaited<ReturnType<Asker['health']>>;
  place?: Can;
  plate?: Can;
}

const LIVE = { version: '1', mode: 'live', model: 'model-a' };

function fakeAsker(script: Script = {}): Asker & { asked: string[]; healthCalls: number } {
  const asked: string[] = [];
  const refuse = (what: string): Promise<Asked<never>> => {
    asked.push(what);
    throw new Error(`${what} must not be called by prepareRun.`);
  };
  const self = {
    asked,
    healthCalls: 0,
    async health() {
      self.healthCalls += 1;
      return script.health ?? (script.commit === undefined ? LIVE : { ...LIVE, commit: script.commit });
    },
    async canAskPlace(): Promise<Can> {
      return script.place ?? { can: true };
    },
    async canAskPlate(): Promise<Can> {
      return script.plate ?? { can: true };
    },
    structure: () => refuse('structure'),
    place: () => refuse('place'),
    plate: () => refuse('plate'),
    async close() {},
  };
  return self;
}

/** The commit a tag names, as the server of a tagged build would say it. */
async function tagCommit(tag: string): Promise<string> {
  return (await git('rev-parse', `${tag}^{commit}`)).trim();
}

const NOW = new Date('2026-12-11T09:00:00.000Z');

function deps(asker: Asker = fakeAsker()): RunDeps & { lines: string[] } {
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

/** S2-001 and S2-004 are open; S2-002 and S2-003 are sealed. The seal and the manifest are written as the sealing task writes them. */
async function sealedRepo(): Promise<void> {
  for (const id of ['S2-001', 'S2-004']) await putCase('eval/cases/open', id, S2(id));
  for (const id of ['S2-002', 'S2-003']) await putCase('eval/sealed', id, S2(id));
  const manifest = await manifestText(root);
  await put(MANIFEST, manifest);
  await put(
    SEAL_FILE,
    JSON.stringify(
      SealFileSchema.parse({
        rule: SEAL_RULE,
        sealedAt: NOW.toISOString(),
        manifestSha256: sha256(manifest),
        sealed: { S1: 0, S2: 2, S3: 0 },
        open: { S1: 0, S2: 2, S3: 0 },
      }),
    ),
  );
  await put('eval/core/rule.ts', 'export const rule = 1;\n');
  await put('e2e/a.spec.ts', 'export {};\n');
  await commit('everything');
  await git('tag', 'final');
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'runner-'));
  await git('init', '-q');
  await git('config', 'user.email', 'a@example.test');
  await git('config', 'user.name', 'A');
  await put('README.md', 'x\n');
  await commit('first');
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('the runner before the first case', () => {
  it('never reads the sealed folder for the open half', async () => {
    await putCase('eval/cases/open', 'S2-001', S2('S2-001'));
    await putCase('eval/cases/open', 'S2-004', S2('S2-004'));
    await put('eval/sealed/S2-002.json', 'this is not JSON');
    await put('eval/sealed/notes.txt', 'nor is this');
    const asker = fakeAsker();
    const prepared = await prepareRun(options(), deps(asker));
    expect(prepared.todo.map((c) => c.id)).toEqual(['S2-001', 'S2-004']);
    expect(prepared.file.planned).toEqual(['S2-001', 'S2-004']);
    expect(prepared.todo.every((c) => c.id !== 'S2-002' && c.id !== 'S2-003')).toBe(true);
    expect(asker.asked).toEqual([]);
    expect((await loadResult(prepared.path))?.planned).toEqual(['S2-001', 'S2-004']);
  });

  it('will not open the sealed half unless everything holds', async () => {
    await sealedRepo();
    const sealed = (over: Partial<RunOptions> = {}) => options({ build: 'final', half: 'sealed', ...over });

    expect(await sealedGuard(sealed())).toEqual([]);
    const served = fakeAsker({ commit: await tagCommit('final') });
    expect((await prepareRun(sealed(), deps(served))).todo.map((c) => c.id)).toEqual(['S2-002', 'S2-003']);

    expect(await sealedGuard(sealed({ build: 'working' }))).toContain('A sealed case is run only on a tagged build: round1, r2-start or final.');
    expect(await sealedGuard(sealed({ label: 'claude' }))).toContain('A labelled run is for the open half.');

    // A change under e2e/ is free; a change in eval/core is not.
    await put('e2e/b.spec.ts', 'export {};\n');
    await commit('browser tests');
    expect(await sealedGuard(sealed())).toEqual([]);

    await put('eval/core/rule.ts', 'export const rule = 2;\n');
    const dirty = await sealedGuard(sealed());
    expect(dirty).toHaveLength(1);
    expect(dirty[0]).toContain('The working folder differs from the tag final in eval/core/rule.ts.');
    await commit('a later change to the core');
    expect((await sealedGuard(sealed())).join(' ')).toContain('eval/core/rule.ts');
    await expect(prepareRun(sealed(), deps())).rejects.toBeInstanceOf(RunRefused);
    await git('reset', '-q', '--hard', 'final');
    expect(await sealedGuard(sealed())).toEqual([]);

    // A changed byte in a sealed file, committed so that only the manifest can tell.
    await put('eval/sealed/S2-003.json', JSON.stringify({ ...S2('S2-003'), true_place: 'P-2' }));
    await git('tag', '-f', 'final');
    await commit('a changed truth');
    await git('tag', '-f', 'final');
    expect((await sealedGuard(sealed())).join(' ')).toContain('eval/sealed/S2-003.json has changed');
    await git('reset', '-q', '--hard', 'HEAD~1');

    // The tag is gone.
    await git('tag', '-d', 'final');
    expect(await sealedGuard(sealed())).toContain('There is no tag final. The sealed half is opened only after the final build is tagged.');
  });

  it('a change under eval/results does not block the sealed half', async () => {
    await sealedRepo();
    const sealed = options({ build: 'final', half: 'sealed' });
    await put('eval/results/final.S2.sealed.json', '{}');
    expect(await sealedGuard(sealed)).toEqual([]);
    await commit('a result');
    await put('eval/results/final.S1.sealed.json', '{}');
    await put('eval/GATE.md', 'gate\n');
    await commit('more results');
    expect(await sealedGuard(sealed)).toEqual([]);
  });

  it('will not score an answer made with no model', async () => {
    await put('examples/photos/shanti-a-P1.jpg', 'p1');
    await put('examples/photos/shanti-a-P4.jpg', 'p4');
    await put('eval/cases/open/S1-P1.json', { id: 'S1-P1', view: 'P1' });
    await put('eval/cases/open/S1-P4.json', { id: 'S1-P4', view: 'P4' });
    const asker = fakeAsker({ health: { version: '1', mode: 'standin', model: 'standin' } });
    await expect(prepareRun(options({ set: 'S1' }), deps(asker))).rejects.toThrow(
      /^No AI model is connected at http:\/\/localhost:1\. A model-scored set is not run without one\.$/,
    );
    expect(asker.asked).toEqual([]);
    expect(await names('eval/results')).toEqual([]);

    await putCase('eval/cases/open', 'S2-001', S2('S2-001'));
    const place = await prepareRun(options({ set: 'S2' }), deps(asker));
    expect(place.todo.map((c) => c.id)).toEqual(['S2-001']);
  });

  it('files could not be asked, and reads no case', async () => {
    const asker = fakeAsker({ place: { can: false, why: 'This build has no place route.' } });
    const prepared = await prepareRun(options({ build: 'working' }), deps(asker));
    expect(prepared.finished).toBe('done');
    expect(prepared.todo).toEqual([]);
    const saved = await loadResult(prepared.path);
    expect(saved?.canAsk).toBe(false);
    expect(saved?.cannotAskWhy).toBe('This build has no place route.');
    expect(saved?.planned).toEqual([]);
    expect(saved?.cases).toEqual([]);
    expect(saved?.sessions[0]?.stopped?.why).toBe('done');
    expect(await names('eval/cases')).toEqual([]);
  });

  it('files a stop and returns it', async () => {
    const asker = fakeAsker({ place: { kind: 'stop', why: 'unreachable', message: 'No answer.' } });
    const prepared = await prepareRun(options(), deps(asker));
    expect(prepared.finished).toBe('unreachable');
    expect((await loadResult(prepared.path))?.sessions[0]?.stopped?.why).toBe('unreachable');
  });

  it('will not run a sealed id from the open folder', async () => {
    await putCase('eval/cases/open', 'S2-002', S2('S2-002'));
    const asker = fakeAsker();
    const error = await prepareRun(options(), deps(asker)).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(RunRefused);
    expect((error as RunRefused).reasons).toEqual(['S2-002 is a sealed id and lies in eval/cases/open.']);
    expect(asker.asked).toEqual([]);
    expect(await names('eval/results')).toEqual([]);
  });

  it('will not resume on other truth, another commit or another model', async () => {
    // Other truth.
    await putCase('eval/cases/open', 'S2-001', S2('S2-001'));
    await prepareRun(options(), deps());
    await put('eval/cases/open/S2-001.json', { ...S2('S2-001'), true_place: 'P-2' });
    await expect(prepareRun(options(), deps())).rejects.toThrow(
      'The case files changed since this run began. Truth is never changed after it is written.',
    );

    // Another commit of a tag.
    await git('tag', 'round1');
    await prepareRun(options({ build: 'round1', set: 'S2' }), deps(fakeAsker({ commit: await tagCommit('round1') })));
    await put('eval/cases/open/S2-001.json', S2('S2-001'));
    await commit('later');
    await git('tag', '-f', 'round1');
    await expect(prepareRun(options({ build: 'round1' }), deps(fakeAsker({ commit: await tagCommit('round1') })))).rejects.toThrow(
      'This result file was begun on another commit of round1.',
    );
  });

  it('will not resume on another model', async () => {
    await put('examples/photos/shanti-a-P1.jpg', 'p1');
    await put('eval/cases/open/S1-P1.json', { id: 'S1-P1', view: 'P1' });
    await prepareRun(options({ set: 'S1' }), deps());
    const other = fakeAsker({ health: { version: '1', mode: 'live', model: 'model-b' } });
    await expect(prepareRun(options({ set: 'S1' }), deps(other))).rejects.toThrow(
      'This result file was begun on model-a; the server now reports model-b. Every build runs on the same model.',
    );
  });

  it('refuses a tagged build when the server is not that commit, and writes nothing', async () => {
    await sealedRepo();
    const tag = await tagCommit('final');
    const sealed = options({ build: 'final', half: 'sealed' });

    // Another commit.
    const other = fakeAsker({ commit: 'a'.repeat(40) });
    const wrong = await prepareRun(sealed, deps(other)).catch((e: unknown) => e);
    expect(wrong).toBeInstanceOf(RunRefused);
    expect((wrong as RunRefused).reasons).toEqual([`The server at http://localhost:1 runs aaaaaaa, not final (${tag.slice(0, 7)}).`]);

    // A server that does not say.
    const silent = await prepareRun(sealed, deps(fakeAsker())).catch((e: unknown) => e);
    expect(silent).toBeInstanceOf(RunRefused);
    expect((silent as RunRefused).reasons).toEqual(['The server at http://localhost:1 does not say which commit it runs. Start it with scripts/serve-build.sh final.']);
    const nulled = await prepareRun(sealed, deps(fakeAsker({ health: { ...LIVE, commit: null } as never }))).catch((e: unknown) => e);
    expect((nulled as RunRefused).reasons[0]).toContain('does not say which commit it runs');

    expect(await names('eval/results')).toEqual([]);

    // The same commit runs, and the stored session keeps only the fields of a result file.
    const prepared = await prepareRun(sealed, deps(fakeAsker({ commit: tag })));
    expect(prepared.todo.map((c) => c.id)).toEqual(['S2-002', 'S2-003']);
    expect((await loadResult(prepared.path))?.sessions[0]?.health).toEqual(LIVE);
  });

  it('does not check the commit of the working build', async () => {
    await putCase('eval/cases/open', 'S2-001', S2('S2-001'));
    const prepared = await prepareRun(options({ build: 'working' }), deps(fakeAsker({ commit: 'b'.repeat(40) })));
    expect(prepared.todo.map((c) => c.id)).toEqual(['S2-001']);
    expect((await prepareRun(options({ build: 'working' }), deps(fakeAsker()))).todo.map((c) => c.id)).toEqual(['S2-001']);
  });

  it('leaves out a case that was seen early', async () => {
    await sealedRepo();
    await put('eval/seen-early.json', [{ id: 'S2-003', reason: 'It was shown in a demo.' }]);
    const prepared = await prepareRun(options({ build: 'final', half: 'sealed' }), deps(fakeAsker({ commit: await tagCommit('final') })));
    expect(prepared.file.planned).toEqual(['S2-002', 'S2-003']);
    expect(prepared.file.excluded).toEqual([{ id: 'S2-003', reason: 'It was shown in a demo.' }]);
    expect(prepared.todo.map((c) => c.id)).toEqual(['S2-002']);
  });

  it('refuses a missing picture before the first request', async () => {
    await putCase('eval/cases/open', 'S2-001', S2('S2-001'), 'none');
    const asker = fakeAsker();
    await expect(prepareRun(options(), deps(asker))).rejects.toThrow(/S2-001\.jpg is missing/);
    expect(asker.asked).toEqual([]);
    expect(await names('eval/results')).toEqual([]);
  });

  it('goes on in the same file with another --case, and a file made from one case is not complete', async () => {
    for (const id of ['S2-001', 'S2-004', 'S2-005', 'S2-008']) await putCase('eval/cases/open', id, S2(id));
    const answer = async (path: string, id: string): Promise<void> => {
      const file = await loadResult(path);
      if (file === undefined) throw new Error('no file');
      file.cases.push({ kind: 'place', id, at: NOW.toISOString(), seconds: 1, true_place: 'P-1', status: 'placed', count: 'right' });
      await saveResult(join(root, 'eval/results'), file);
    };

    const first = await prepareRun(options({ only: ['S2-001'] }), deps());
    expect(first.todo.map((c) => c.id)).toEqual(['S2-001']);
    expect(first.file.planned).toEqual(['S2-001', 'S2-004', 'S2-005', 'S2-008']);
    const hash = first.file.casesSha256;
    await answer(first.path, 'S2-001');

    const second = await prepareRun(options({ only: ['S2-004'] }), deps());
    expect(second.path).toBe(first.path);
    expect(second.file.casesSha256).toBe(hash);
    expect(second.file.planned).toEqual(first.file.planned);
    expect(second.todo.map((c) => c.id)).toEqual(['S2-004']);
    expect(second.file.cases.map((c) => c.id)).toEqual(['S2-001']);
    await answer(second.path, 'S2-004');

    const saved = await loadResult(second.path);
    expect(saved?.cases.map((c) => c.id)).toEqual(['S2-001', 'S2-004']);
    expect(notRun(saved as NonNullable<typeof saved>)).toEqual(['S2-005', 'S2-008']);

    const third = await prepareRun(options(), deps());
    expect(third.file.casesSha256).toBe(hash);
    expect(third.todo.map((c) => c.id)).toEqual(['S2-005', 'S2-008']);
    expect(await names('eval/results')).toHaveLength(1);
  });

  it('refuses a --case that is not in the folder', async () => {
    await putCase('eval/cases/open', 'S2-001', S2('S2-001'));
    const error = await prepareRun(options({ only: ['S2-004'] }), deps()).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(RunRefused);
    expect((error as RunRefused).reasons).toEqual(['S2-004 is not among the open S2 cases in eval/cases/open.']);
    expect(await names('eval/results')).toEqual([]);
  });

  it('runs household plates first', async () => {
    await putCase('eval/cases/open', 'S3-001', S3('S3-001'), 'both');
    await putCase('eval/cases/open', 'S3-004', S3('S3-004', true), 'both');
    await putCase('eval/cases/open', 'S3-005', S3('S3-005'), 'both');
    await putCase('eval/cases/open', 'S3-008', S3('S3-008', true), 'both');
    const prepared = await prepareRun(options({ set: 'S3', part: 'plates' }), deps());
    expect(prepared.todo.map((c) => c.id)).toEqual(['S3-004', 'S3-008', 'S3-001', 'S3-005']);
    expect(prepared.file.set).toBe('S3-plates');
    expect(await readFile(prepared.path, 'utf8')).toContain('"set": "S3-plates"');
  });
});
