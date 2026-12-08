import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEMO_SPEC } from '../../shared/demo.js';
import { FileStore, MemoryStore, type Store, type StoredProject } from '../store.js';

const project = (id: string, createdAt: string, name = `Block ${id}`): StoredProject => ({
  id,
  createdAt,
  name,
  place: 'Indore',
  spec: DEMO_SPEC,
  anchors: [{ node: 'B2', face: 'south', height: 1.2 }],
});

function listsProjects(make: () => Store | Promise<Store>) {
  it('lists nothing when no project has been stored', async () => {
    expect(await (await make()).listProjects()).toEqual([]);
  });

  it('lists every stored project, newest first', async () => {
    const store = await make();
    await store.saveProject(project('older', '2026-01-01T00:00:00.000Z'));
    await store.saveProject(project('newest', '2026-03-01T00:00:00.000Z'));
    await store.saveProject(project('middle', '2026-02-01T00:00:00.000Z'));
    const listed = await store.listProjects();
    expect(listed.map((p) => p.id)).toEqual(['newest', 'middle', 'older']);
    expect(listed[0]).toEqual(project('newest', '2026-03-01T00:00:00.000Z'));
  });

  it('lists a project once after it is saved again', async () => {
    const store = await make();
    await store.saveProject(project('same', '2026-01-01T00:00:00.000Z', 'First name'));
    await store.saveProject(project('same', '2026-01-01T00:00:00.000Z', 'Second name'));
    expect((await store.listProjects()).map((p) => p.name)).toEqual(['Second name']);
  });

  it('hands out copies, so a caller cannot change what is stored', async () => {
    const store = await make();
    await store.saveProject(project('kept', '2026-01-01T00:00:00.000Z'));
    const [first] = await store.listProjects();
    if (first) first.name = 'Changed by the caller';
    expect((await store.listProjects())[0]?.name).toBe('Block kept');
  });
}

describe('MemoryStore.listProjects', () => {
  listsProjects(() => new MemoryStore());
});

describe('FileStore.listProjects', () => {
  let root: string;
  beforeEach(async () => {
    root = await mkdtemp(path.join(os.tmpdir(), 'pramaan-projects-'));
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  listsProjects(() => new FileStore(root));

  it('reads projects another instance wrote to the same directory', async () => {
    await new FileStore(root).saveProject(project('shared', '2026-01-01T00:00:00.000Z'));
    expect((await new FileStore(root).listProjects()).map((p) => p.id)).toEqual(['shared']);
  });

  it('skips files that are not finished project records', async () => {
    const store = new FileStore(root);
    await store.saveProject(project('real', '2026-01-01T00:00:00.000Z'));
    await writeFile(path.join(root, 'projects', 'half.json.123.tmp'), '{"id":"half"');
    await writeFile(path.join(root, 'projects', 'notes.txt'), 'not a project');
    expect(await readdir(path.join(root, 'projects'))).toHaveLength(3);
    expect((await store.listProjects()).map((p) => p.id)).toEqual(['real']);
  });

  it('does not list checks or issues as projects', async () => {
    const store = new FileStore(root);
    await store.saveIssue('session-aaaaaaaaaaaaaaaa', {
      id: 'issue1',
      createdAt: '2026-01-01T00:00:00.000Z',
      runId: 'run1',
      n: 1,
      elementId: 'COL-S0-A1',
      elementLabel: 'Column A1 · ground floor',
      severity: 'high',
      language: 'en',
      title: 't',
      location: 'l',
      description: 'd',
      action: 'a',
      drafted: true,
    });
    expect(await store.listProjects()).toEqual([]);
  });
});
