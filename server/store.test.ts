import { mkdtemp, mkdir, readFile, readdir, rm, utimes, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import type { CheckRun, Issue } from '../shared/api.js';
import type { Finding } from '../shared/findings.js';
import type { UnitCheck } from '../shared/unit/types.js';
import { DEMO_PROJECT_ID, DEMO_SPEC } from '../shared/demo.js';
import { PLANT_PROJECT_ID, loadProject } from './projects.js';
import { FileStore, MemoryStore, type Store, type StoredProject } from './store.js';

function finding(n: number): Finding {
  return {
    n,
    elementId: `el-${n}`,
    kind: 'column',
    label: `Column ${n}`,
    status: 'present',
    confidence: 0.9,
    note: 'In place.',
    severity: 'major',
    why: 'why',
    reference: 'ref',
    secondLook: { status: 'agreed' },
  } as unknown as Finding;
}

function run(id = 'run1'): CheckRun {
  return {
    id,
    createdAt: '2026-12-09T00:00:00.000Z',
    projectId: 'demo',
    projectName: 'Demo',
    anchorId: 'a1',
    source: 'camera',
    mode: 'live',
    model: 'test',
    appVersion: '0',
    durationMs: 1,
    usage: { inputTokens: 0, outputTokens: 0 },
    costUsd: 0,
    costInr: 0,
    width: 10,
    height: 10,
    marks: [],
    findings: [finding(1), finding(2)],
    warnings: [],
    hashes: { photo: 'p', design: 'd' },
    images: { photo: 'photo', design: 'design' },
  } as unknown as CheckRun;
}

function unit(id: string, createdAt = '2026-12-09T00:00:00.000Z'): UnitCheck {
  return { id, createdAt, projectId: 'demo', projectName: 'Demo', outcome: null, images: { photo: 'photo' } } as unknown as UnitCheck;
}

const images = { photo: Buffer.from('p'), design: Buffer.from('d') };
const dirs: string[] = [];

afterAll(async () => {
  await Promise.all(dirs.map((d) => rm(d, { recursive: true, force: true })));
});

const stores: { name: string; make: () => Promise<{ store: Store; dir?: string }> }[] = [
  { name: 'MemoryStore', make: async () => ({ store: new MemoryStore() }) },
  {
    name: 'FileStore',
    make: async () => {
      const dir = await mkdtemp(path.join(os.tmpdir(), 'store-'));
      dirs.push(dir);
      return { store: new FileStore(dir), dir };
    },
  },
];

describe.each(stores)('clearDecision, $name', ({ make, name }) => {
  async function seeded() {
    const made = await make();
    await made.store.saveRun('s1', run(), images);
    return made;
  }
  const decision = { verdict: 'confirmed', note: 'seen' } as const;

  it('takes a decision off, in the returned check and in the stored one', async () => {
    const { store } = await seeded();
    await store.setDecision('s1', 'run1', 1, decision);
    const cleared = await store.clearDecision('s1', 'run1', 1);
    expect(cleared?.findings[0]).not.toHaveProperty('decision');
    const stored = await store.getRun('s1', 'run1');
    expect(stored?.findings[0]).not.toHaveProperty('decision');
  });

  it('leaves a finding with no decision as it is', async () => {
    const { store } = await seeded();
    const before = await store.getRun('s1', 'run1');
    const after = await store.clearDecision('s1', 'run1', 2);
    expect(after).toEqual(before);
    expect(await store.getRun('s1', 'run1')).toEqual(before);
  });

  it('returns undefined and changes nothing for an unknown check, finding or session', async () => {
    const { store } = await seeded();
    await store.setDecision('s1', 'run1', 1, decision);
    const before = await store.getRun('s1', 'run1');
    expect(await store.clearDecision('s1', 'nope', 1)).toBeUndefined();
    expect(await store.clearDecision('s1', 'run1', 99)).toBeUndefined();
    expect(await store.clearDecision('s2', 'run1', 1)).toBeUndefined();
    expect(await store.getRun('s1', 'run1')).toEqual(before);
    expect(before?.findings[0]?.decision).toEqual(decision);
  });

  it("leaves another finding's decision in place", async () => {
    const { store } = await seeded();
    await store.setDecision('s1', 'run1', 1, decision);
    await store.setDecision('s1', 'run1', 2, { verdict: 'dismissed' });
    const cleared = await store.clearDecision('s1', 'run1', 1);
    expect(cleared?.findings[0]).not.toHaveProperty('decision');
    expect(cleared?.findings[1]?.decision).toEqual({ verdict: 'dismissed' });
    expect((await store.getRun('s1', 'run1'))?.findings[1]?.decision).toEqual({ verdict: 'dismissed' });
  });

  if (name === 'FileStore') {
    it('leaves no decision in the file on disk and no .tmp file', async () => {
      const { store, dir } = await seeded();
      await store.setDecision('s1', 'run1', 1, decision);
      await store.clearDecision('s1', 'run1', 1);
      const runs = path.join(dir as string, 'runs', 's1');
      const onDisk = JSON.parse(await readFile(path.join(runs, 'run1.json'), 'utf8')) as CheckRun;
      expect(onDisk.findings[0]).not.toHaveProperty('decision');
      expect((await readdir(runs)).filter((f) => f.endsWith('.tmp'))).toEqual([]);
    });
  }
});

describe.each(stores)('eraseSession, $name', ({ make }) => {
  const issue = { id: 'i1', createdAt: '2026-12-09T00:00:00.000Z', runId: 'run1', n: 1, title: 't' } as unknown as Issue;

  it('says how many checks and issues went, and a second erase gives zeros', async () => {
    const { store } = await make();
    await store.saveRun('s1', run('run1'), images);
    await store.saveRun('s1', run('run2'), images);
    await store.saveIssue('s1', issue);
    expect(await store.eraseSession('s1')).toEqual({ erased: 3, checks: 2, issues: 1 });
    expect(await store.listRuns('s1')).toEqual([]);
    expect(await store.listIssues('s1')).toEqual([]);
    expect(await store.eraseSession('s1')).toEqual({ erased: 0, checks: 0, issues: 0 });
  });

  it("leaves another session's data untouched", async () => {
    const { store } = await make();
    await store.saveRun('s1', run('run1'), images);
    await store.saveRun('s2', run('run1'), images);
    await store.saveIssue('s2', issue);
    expect(await store.eraseSession('s1')).toEqual({ erased: 1, checks: 1, issues: 0 });
    expect(await store.listRuns('s2')).toHaveLength(1);
    expect(await store.listIssues('s2')).toHaveLength(1);
  });
});

describe.each(stores)('unit checks, $name', ({ make }) => {
  const pics = { photo: Buffer.from('up'), plate: Buffer.from('pl') };

  it('saves, reads, lists newest first, and gives pictures by name', async () => {
    const { store } = await make();
    await store.saveUnitCheck('s1', unit('u1', '2026-12-08T00:00:00.000Z'), pics);
    await store.saveUnitCheck('s1', unit('u2', '2026-12-09T00:00:00.000Z'), { photo: Buffer.from('up2') });
    expect(await store.getUnitCheck('s1', 'u1')).toEqual(unit('u1', '2026-12-08T00:00:00.000Z'));
    expect((await store.listUnitChecks('s1')).map((c) => c.id)).toEqual(['u2', 'u1']);
    expect(await store.getUnitImage('s1', 'u1', 'photo')).toEqual(Buffer.from('up'));
    expect(await store.getUnitImage('s1', 'u1', 'plate')).toEqual(Buffer.from('pl'));
    expect(await store.getUnitImage('s1', 'u2', 'photo')).toEqual(Buffer.from('up2'));
    expect(await store.getUnitImage('s1', 'u2', 'plate')).toBeUndefined();
    expect(await store.getUnitCheck('s1', 'nope')).toBeUndefined();
  });

  it('keeps a unit check under its own session only', async () => {
    const { store } = await make();
    await store.saveUnitCheck('s1', unit('u1'), pics);
    expect(await store.getUnitCheck('s2', 'u1')).toBeUndefined();
    expect(await store.listUnitChecks('s2')).toEqual([]);
    expect(await store.getUnitImage('s2', 'u1', 'photo')).toBeUndefined();
    expect(await store.updateUnitCheck('s2', 'u1', (c) => c)).toBeUndefined();
  });

  it('applies a change and stores a plate picture given with it', async () => {
    const { store } = await make();
    await store.saveUnitCheck('s1', unit('u1'), { photo: Buffer.from('up') });
    const next = await store.updateUnitCheck('s1', 'u1', (c) => ({ ...c, projectName: 'Changed' }), { plate: Buffer.from('crop') });
    expect(next?.projectName).toBe('Changed');
    expect((await store.getUnitCheck('s1', 'u1'))?.projectName).toBe('Changed');
    expect(await store.getUnitImage('s1', 'u1', 'plate')).toEqual(Buffer.from('crop'));
    expect(await store.updateUnitCheck('s1', 'nope', (c) => c)).toBeUndefined();
  });

  it('lands two updates started together, the second seeing the first', async () => {
    const { store } = await make();
    await store.saveUnitCheck('s1', unit('u1'), pics);
    await Promise.all([
      store.updateUnitCheck('s1', 'u1', (c) => ({ ...c, projectName: `${c.projectName}+a` })),
      store.updateUnitCheck('s1', 'u1', (c) => ({ ...c, projectName: `${c.projectName}+b` })),
    ]);
    expect((await store.getUnitCheck('s1', 'u1'))?.projectName).toBe('Demo+a+b');
  });

  it('erases with the session, counting a unit check as a check', async () => {
    const { store } = await make();
    const issue = { id: 'i1', createdAt: '2026-12-09T00:00:00.000Z', runId: 'run1', n: 1, title: 't' } as unknown as Issue;
    await store.saveRun('s1', run('run1'), images);
    await store.saveUnitCheck('s1', unit('u1'), pics);
    await store.saveIssue('s1', issue);
    await store.saveUnitCheck('s2', unit('u1'), pics);
    expect(await store.eraseSession('s1')).toEqual({ erased: 3, checks: 2, issues: 1 });
    expect(await store.listUnitChecks('s1')).toEqual([]);
    expect(await store.getUnitImage('s1', 'u1', 'photo')).toBeUndefined();
    expect(await store.listUnitChecks('s2')).toHaveLength(1);
  });

  it('purges an old unit check with its pictures and keeps a new one', async () => {
    const { store } = await make();
    await store.saveUnitCheck('s1', unit('old', '2026-01-01T00:00:00.000Z'), pics);
    await store.saveUnitCheck('s1', unit('new', '2026-12-09T00:00:00.000Z'), pics);
    expect(await store.purge(new Date('2026-06-01T00:00:00.000Z'))).toBe(1);
    expect((await store.listUnitChecks('s1')).map((c) => c.id)).toEqual(['new']);
    expect(await store.getUnitImage('s1', 'old', 'photo')).toBeUndefined();
    expect(await store.getUnitImage('s1', 'old', 'plate')).toBeUndefined();
    expect(await store.getUnitImage('s1', 'new', 'plate')).toEqual(Buffer.from('pl'));
  });
});

describe('unit checks on disk', () => {
  const pics = { photo: Buffer.from('up'), plate: Buffer.from('pl') };

  it('writes the runs-style files, leaves nothing after erase or purge, and refuses unsafe names', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'store-'));
    dirs.push(dir);
    const store = new FileStore(dir);
    await store.saveUnitCheck('s1', unit('u1'), pics);
    expect((await readdir(path.join(dir, 'units', 's1'))).sort()).toEqual(['u1-photo.jpg', 'u1-plate.jpg', 'u1.json']);
    await expect(store.saveUnitCheck('../x', unit('u1'), pics)).rejects.toThrow('Unsafe id');
    await expect(store.saveUnitCheck('s1', unit('../u'), pics)).rejects.toThrow('Unsafe id');
    expect(() => store.getUnitCheck('s1', '../u')).toThrow('Unsafe id');
    await store.saveRun('s1', run('run1'), images);
    await store.saveIssue('s1', { id: 'i1', createdAt: '2026-12-09T00:00:00.000Z', runId: 'run1', n: 1, title: 't' } as unknown as Issue);
    expect(await store.eraseSession('s1')).toEqual({ erased: 3, checks: 2, issues: 1 });
    expect(await readdir(path.join(dir, 'units'))).toEqual([]);
    await store.saveUnitCheck('s1', unit('old', '2026-01-01T00:00:00.000Z'), pics);
    expect(await store.purge(new Date('2026-06-01T00:00:00.000Z'))).toBe(1);
    // A session with nothing left has no folder.
    expect(await readdir(path.join(dir, 'units'))).toEqual([]);
  });
});

describe('files of a store two instances share', () => {
  const issue = (id: string, title = 't'): Issue => ({ id, createdAt: '2026-12-09T00:00:00.000Z', runId: 'run1', n: 1, title }) as unknown as Issue;

  it('two instances that write the same record at the same moment both succeed, and no temporary file is left', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'store-'));
    dirs.push(dir);
    // Two stores on one folder are two instances with the same process id, as two revisions on one bucket are.
    const a = new FileStore(dir);
    const b = new FileStore(dir);
    for (let i = 0; i < 25; i++) {
      await Promise.all([a.saveIssue('s1', issue('same', `a${i}`)), b.saveIssue('s1', issue('same', `b${i}`))]);
    }
    expect(await readdir(path.join(dir, 'issues', 's1'))).toEqual(['same.json']);
    expect(await a.listIssues('s1')).toHaveLength(1);
  });

  it('names a temporary file with a random id, not the process id', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'store-'));
    dirs.push(dir);
    const store = new FileStore(dir) as unknown as { tmpName(file: string): string };
    const one = store.tmpName('/x/a.json');
    const two = store.tmpName('/x/a.json');
    expect(one).toMatch(/^\/x\/a\.json\.[0-9a-f-]{36}\.tmp$/);
    expect(two).not.toBe(one);
    expect(one).not.toContain(`.${process.pid}.`);
  });

  it('lists issues from finished records only: a leftover temporary file and a stray file are skipped', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'store-'));
    dirs.push(dir);
    const store = new FileStore(dir);
    await store.saveIssue('s1', issue('real'));
    const folder = path.join(dir, 'issues', 's1');
    await mkdir(folder, { recursive: true });
    // A whole copy left by a write that stopped between its two steps, a half-written one, and a file that is no record.
    await writeFile(path.join(folder, 'real.json.0b0e7f0a-1111-4222-8333-444455556666.tmp'), JSON.stringify(issue('real')));
    await writeFile(path.join(folder, 'half.json.123.tmp'), '{"id":"half"');
    await writeFile(path.join(folder, 'notes.txt'), 'not an issue');
    expect((await store.listIssues('s1')).map((i) => i.id)).toEqual(['real']);
    // An erase still counts records only.
    expect(await store.eraseSession('s1')).toEqual({ erased: 1, checks: 0, issues: 1 });
  });
});

const CUT = new Date('2026-06-01T00:00:00.000Z');
const OLD = '2026-01-01T00:00:00.000Z';
const NEW = '2026-12-09T00:00:00.000Z';
const project = (id: string, createdAt: string): StoredProject => ({ id, createdAt, name: `Block ${id}`, place: 'Indore', spec: DEMO_SPEC, anchors: [{ node: 'B2', face: 'south', height: 1.2 }] });
const runOf = (id: string, projectId: string, createdAt: string): CheckRun => ({ ...run(id), projectId, createdAt });
const unitOf = (id: string, projectId: string, createdAt: string): UnitCheck => ({ ...unit(id, createdAt), projectId });

describe.each(stores)('the retention of projects, $name', ({ make }) => {
  const pics = { photo: Buffer.from('up') };
  const ids = async (store: Store) => (await store.listProjects()).map((p) => p.id).sort();

  it('deletes a project made before the cut-off that no check was made with, and keeps a newer one', async () => {
    const { store } = await make();
    await store.saveProject(project('old', OLD));
    await store.saveProject(project('new', NEW));
    expect(await store.purge(CUT)).toBe(1);
    expect(await ids(store)).toEqual(['new']);
    expect(await store.getProject('old')).toBeUndefined();
  });

  it('keeps an old project while a check made with it is kept, and deletes it once that check is old too', async () => {
    const { store } = await make();
    await store.saveProject(project('site', OLD));
    await store.saveProject(project('plant', OLD));
    await store.saveRun('s1', runOf('r1', 'site', NEW), images);
    await store.saveUnitCheck('s2', unitOf('u1', 'plant', NEW), pics);
    expect(await store.purge(CUT)).toBe(0);
    expect(await ids(store)).toEqual(['plant', 'site']);
    // The purge noted when each was last used.
    expect((await store.getProject('site'))?.usedAt).toBe(NEW);
    expect((await store.getProject('plant'))?.usedAt).toBe(NEW);
    // A year on, the checks are old and so are the projects: two checks and two projects go.
    expect(await store.purge(new Date('2027-12-09T00:00:00.000Z'))).toBe(4);
    expect(await ids(store)).toEqual([]);
  });

  it('an erase keeps the projects, each for the retention after its newest erased check', async () => {
    const { store } = await make();
    await store.saveProject(project('site', OLD));
    await store.saveRun('s1', runOf('r1', 'site', '2026-11-01T00:00:00.000Z'), images);
    await store.saveRun('s1', runOf('r2', 'site', NEW), images);
    expect(await store.eraseSession('s1')).toEqual({ erased: 2, checks: 2, issues: 0 });
    expect((await store.getProject('site'))?.usedAt).toBe(NEW);
    // No check is left, and the project was made before the cut-off: it stays, because it was used after it.
    expect(await store.purge(CUT)).toBe(0);
    expect(await ids(store)).toEqual(['site']);
    expect(await store.purge(new Date('2027-12-09T00:00:00.000Z'))).toBe(1);
  });

  it('never touches the built-in projects, which are not stored', async () => {
    const { store } = await make();
    await store.saveRun('s1', runOf('r1', DEMO_PROJECT_ID, OLD), images);
    await store.saveUnitCheck('s1', unitOf('u1', PLANT_PROJECT_ID, OLD), pics);
    await store.eraseSession('s1');
    await store.purge(new Date('2030-01-01T00:00:00.000Z'));
    expect(await store.listProjects()).toEqual([]);
    expect((await loadProject(store, DEMO_PROJECT_ID))?.id).toBe(DEMO_PROJECT_ID);
    expect((await loadProject(store, PLANT_PROJECT_ID))?.id).toBe(PLANT_PROJECT_ID);
  });

  it('counts runs, unit checks, issues and projects that went', async () => {
    const { store } = await make();
    await store.saveProject(project('old', OLD));
    await store.saveRun('s1', runOf('r1', 'old', OLD), images);
    await store.saveUnitCheck('s1', unitOf('u1', 'old', OLD), pics);
    await store.saveIssue('s1', { id: 'i1', createdAt: OLD, runId: 'r1', n: 1, title: 't' } as unknown as Issue);
    expect(await store.purge(CUT)).toBe(4);
  });
});

describe('the purge on disk', () => {
  const pics = { photo: Buffer.from('up'), plate: Buffer.from('pl') };
  const day = 24 * 60 * 60 * 1000;
  async function disk() {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'store-'));
    dirs.push(dir);
    return { dir, store: new FileStore(dir) };
  }
  const aged = async (file: string, at: Date) => utimes(file, at, at);

  it('takes the write queue once for each deletion, not once for the whole walk', async () => {
    const { store } = await disk();
    for (const id of ['a', 'b', 'c']) await store.saveRun('s1', runOf(id, 'demo', OLD), images);
    await store.saveRun('s1', runOf('kept', 'demo', NEW), images);
    const queue = store as unknown as { serial: (task: () => Promise<unknown>) => Promise<unknown> };
    const serial = queue.serial.bind(store);
    let taken = 0;
    queue.serial = (task) => {
      taken++;
      return serial(task);
    };
    expect(await store.purge(CUT)).toBe(3);
    // One for each of the three records that went, and one to look at the session's folder: never one for all.
    expect(taken).toBeGreaterThanOrEqual(3);
    expect((await store.listRuns('s1')).map((r) => r.id)).toEqual(['kept']);
  });

  it('lets a save through while it walks', async () => {
    const { store } = await disk();
    for (let i = 0; i < 40; i++) await store.saveIssue('s1', { id: `old${i}`, createdAt: OLD, runId: 'r', n: 1, title: 't' } as unknown as Issue);
    const order: string[] = [];
    const purged = store.purge(CUT).then((n) => {
      order.push('purge');
      return n;
    });
    const saved = store.saveIssue('s2', { id: 'new', createdAt: NEW, runId: 'r', n: 1, title: 't' } as unknown as Issue).then(() => order.push('save'));
    await Promise.all([purged, saved]);
    expect(order).toEqual(['save', 'purge']);
    expect(await purged).toBe(40);
    expect(await store.listIssues('s2')).toHaveLength(1);
  });

  it('removes a temporary file that is older than a day, in every folder, and leaves a fresh one', async () => {
    const { dir, store } = await disk();
    await store.saveRun('s1', runOf('r1', 'demo', NEW), images);
    await store.saveProject(project('p1', NEW));
    expect(await store.take('checks', '2026-12-09', 5)).toBe(true);
    const now = new Date('2026-12-09T12:00:00.000Z');
    const places = [path.join(dir, 'runs', 's1'), path.join(dir, 'projects'), path.join(dir, 'counters')];
    for (const place of places) {
      await writeFile(path.join(place, 'x.json.11111111-2222-4333-8444-555555555555.tmp'), '{"half":');
      await aged(path.join(place, 'x.json.11111111-2222-4333-8444-555555555555.tmp'), new Date(now.getTime() - 2 * day));
      await writeFile(path.join(place, 'y.json.66666666-2222-4333-8444-555555555555.tmp'), '{"half":');
      await aged(path.join(place, 'y.json.66666666-2222-4333-8444-555555555555.tmp'), new Date(now.getTime() - 60 * 1000));
    }
    expect(await store.purge(CUT, now)).toBe(0);
    for (const place of places) {
      const names = await readdir(place);
      expect(names.filter((n) => n.endsWith('.tmp'))).toEqual(['y.json.66666666-2222-4333-8444-555555555555.tmp']);
    }
    expect((await store.listRuns('s1')).map((r) => r.id)).toEqual(['r1']);
  });

  it('removes a session’s folder when nothing is left in it, and leaves one that still holds a record', async () => {
    const { dir, store } = await disk();
    await store.saveRun('gone', runOf('r1', 'demo', OLD), images);
    await store.saveRun('stays', runOf('r2', 'demo', OLD), images);
    await store.saveRun('stays', runOf('r3', 'demo', NEW), images);
    expect(await store.purge(CUT)).toBe(2);
    expect(await readdir(path.join(dir, 'runs'))).toEqual(['stays']);
    expect((await readdir(path.join(dir, 'runs', 'stays'))).sort()).toEqual(['r3-design.jpg', 'r3-photo.jpg', 'r3.json']);
  });

  it('ages a record that cannot be read, and a picture whose record never arrived, by the file’s own date', async () => {
    const { dir, store } = await disk();
    await store.saveUnitCheck('s1', unitOf('good', 'demo', NEW), pics);
    const folder = path.join(dir, 'units', 's1');
    for (const [name, at] of [['cutold.json', OLD], ['cutnew.json', NEW], ['lostold-photo.jpg', OLD], ['lostnew-photo.jpg', NEW]] as const) {
      await writeFile(path.join(folder, name), name.endsWith('.json') ? '{"id":"cut' : 'picture');
      await aged(path.join(folder, name), new Date(at));
    }
    expect(await store.purge(CUT, new Date('2026-12-09T12:00:00.000Z'))).toBe(1);
    expect((await readdir(folder)).sort()).toEqual(['cutnew.json', 'good-photo.jpg', 'good-plate.jpg', 'good.json', 'lostnew-photo.jpg']);
  });

  it('is not stopped by a stray file where a session’s folder would be', async () => {
    const { dir, store } = await disk();
    await store.saveRun('s1', runOf('r1', 'demo', OLD), images);
    await writeFile(path.join(dir, 'runs', '.DS_Store'), 'x');
    expect(await store.purge(CUT)).toBe(1);
    expect((await readdir(path.join(dir, 'runs'))).sort()).toEqual(['.DS_Store']);
  });

  it('writes when a project was last used into its record, once, and reads it back at the next purge', async () => {
    const { dir, store } = await disk();
    await store.saveProject(project('site', OLD));
    await store.saveRun('s1', runOf('r1', 'site', NEW), images);
    await store.purge(CUT);
    const stored = JSON.parse(await readFile(path.join(dir, 'projects', 'site.json'), 'utf8')) as StoredProject;
    expect(stored).toMatchObject({ id: 'site', createdAt: OLD, usedAt: NEW, name: 'Block site' });
    expect((await readdir(path.join(dir, 'projects'))).sort()).toEqual(['site.json']);
    // The check is erased by hand from the folder: the record still says when the project was last used.
    await rm(path.join(dir, 'runs'), { recursive: true });
    expect(await store.purge(CUT)).toBe(0);
    expect(await store.getProject('site')).toBeDefined();
  });
});
