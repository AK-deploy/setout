import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEMO_SPEC } from '../../shared/demo.js';
import { FileStore, MemoryStore, type Store, type StoredProject } from '../store.js';
import { type Rig, call, rig } from './testing.js';
import { BUILT_IN_ONLY } from './tools.js';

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

describe('list_projects and get_project: the built-in projects', () => {
  let open: Rig | undefined;
  afterEach(async () => {
    await open?.close();
    open = undefined;
  });

  it('lists the demo block and the sample plant building first, then the stored projects', async () => {
    const store = new MemoryStore();
    await store.saveProject(project('mine', '2026-01-01T00:00:00.000Z'));
    // As over stdio: the caller is a program on this machine, so stored projects are listed.
    open = await rig({ store, deps: { allProjects: true } });
    const { data } = await call(open.client, 'list_projects');
    expect(data).toMatchObject({ total: 3, returned: 3, capped: false, notice: null });
    expect(data.projects.map((p: { project_id: string }) => p.project_id)).toEqual(['shanti-a', 'plant-sample', 'mine']);
    expect(data.projects.map((p: { origin: string }) => p.origin)).toEqual(['built_in', 'built_in', 'stored']);
    expect(data.projects[1].created_at).toBeNull();
    expect(data.projects[1].anchors).toBeGreaterThanOrEqual(1);
    expect(data.sources.map((s: { project_id: string; origin: string }) => [s.project_id, s.origin])).toEqual([
      ['shanti-a', 'built_in'],
      ['plant-sample', 'built_in'],
      ['mine', 'stored'],
    ]);
  });

  it('counts both built-in projects when more projects exist than are returned', async () => {
    const store = new MemoryStore();
    for (let i = 0; i < 70; i++) await store.saveProject(project(`p${i}`, new Date(2026, 0, 1, 0, i).toISOString()));
    open = await rig({ store, deps: { allProjects: true } });
    const { data } = await call(open.client, 'list_projects');
    expect(data).toMatchObject({ total: 72, returned: 60, capped: true });
    expect(data.projects.slice(0, 3).map((p: { project_id: string }) => p.project_id)).toEqual(['shanti-a', 'plant-sample', 'p69']);
  });

  it('lists only the built-in projects to a caller that is not on this machine, says so, and still opens a stored one by its id', async () => {
    const store = new MemoryStore();
    await store.saveProject(project('mine', '2026-01-01T00:00:00.000Z'));
    for (let i = 0; i < 70; i++) await store.saveProject(project(`p${i}`, new Date(2026, 0, 1, 0, i).toISOString()));
    // The default, which the HTTP transport uses: no stored project is listed, however many there are.
    open = await rig({ store });
    const { data, summary, isError } = await call(open.client, 'list_projects');
    expect(isError).toBe(false);
    expect(data).toMatchObject({ total: 2, returned: 2, capped: false, notice: BUILT_IN_ONLY });
    expect(data.projects.map((p: { project_id: string }) => p.project_id)).toEqual(['shanti-a', 'plant-sample']);
    expect(data.sources.map((s: { project_id: string }) => s.project_id)).toEqual(['shanti-a', 'plant-sample']);
    expect(summary).toMatch(/^2 projects: shanti-a/);
    expect(JSON.stringify(data)).not.toContain('mine');
    expect(BUILT_IN_ONLY).toBe('Only the built-in projects are listed here. A project you created is not listed: use the project id you were given when you created it.');
    // The id is the key: whoever holds it reads the project, as before.
    expect((await call(open.client, 'get_project', { project_id: 'mine' })).data).toMatchObject({ project_id: 'mine', origin: 'stored' });
  });

  it('marks the floor sheet of the plant building, and no sheet of the demo block', async () => {
    open = await rig();
    const plant = (await call(open.client, 'get_project', { project_id: 'plant-sample' })).data;
    expect(plant.origin).toBe('built_in');
    const floors = plant.anchors.filter((a: { floor: unknown }) => a.floor !== null);
    expect(floors).toHaveLength(1);
    expect(floors[0]).toMatchObject({ kind: 'desk', floor: { level: 3, room: 'Level 3 plant room' } });
    expect(plant.element_counts).toHaveProperty('pad');
    expect(plant.element_counts).toHaveProperty('unit');
    const demo = (await call(open.client, 'get_project', { project_id: 'shanti-a' })).data;
    for (const anchor of demo.anchors) expect(anchor.floor).toBeNull();
  });
});
