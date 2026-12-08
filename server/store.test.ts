import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import type { CheckRun, Issue } from '../shared/api.js';
import type { Finding } from '../shared/findings.js';
import { FileStore, MemoryStore, type Store } from './store.js';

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
