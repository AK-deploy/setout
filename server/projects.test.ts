import { describe, expect, it } from 'vitest';
import { demoProject } from '../shared/demo.js';
import { generateFrame } from '../shared/frame.js';
import { SAMPLE_JOB } from '../shared/place/sample.js';
import { PLANT_PROJECT_ID, jobRecords, loadProject } from './projects.js';
import { MemoryStore } from './store.js';

describe('projects', () => {
  it('serves the sample job by its id', async () => {
    const store = new MemoryStore();
    const project = await loadProject(store, PLANT_PROJECT_ID);
    expect(project?.name).toBe('Plant building, sample job');
    expect(project?.sample).toBe(true);
    expect(project?.anchors.map((a) => a.id)).toEqual(['F3']);
    const frame = generateFrame(SAMPLE_JOB.spec).length;
    expect((project?.elements.length ?? 0) - frame).toBe(12);
    expect(project?.equipment?.pads).toHaveLength(6);
    expect(await loadProject(store, PLANT_PROJECT_ID)).toBe(project);
  });

  it('leaves the built-in housing block as it was', async () => {
    const project = await loadProject(new MemoryStore(), 'shanti-a');
    expect(project).toEqual(demoProject());
    expect(project?.equipment).toBeUndefined();
    expect(project?.sample).toBeUndefined();
  });

  it('holds records for the sample job only', () => {
    expect(jobRecords(PLANT_PROJECT_ID)).toBe(SAMPLE_JOB.records);
    expect(jobRecords('shanti-a')).toBeUndefined();
  });
});
