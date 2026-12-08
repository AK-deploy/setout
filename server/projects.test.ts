import { describe, expect, it } from 'vitest';
import { AnchorError } from '../shared/anchors.js';
import type { ProjectCreate } from '../shared/api.js';
import { demoProject } from '../shared/demo.js';
import { EquipmentError, equipmentElements } from '../shared/equipment.js';
import { generateFrame } from '../shared/frame.js';
import { SAMPLE_JOB } from '../shared/place/sample.js';
import { PLANT_PROJECT_ID, createProject, jobRecords, loadProject } from './projects.js';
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

  describe('a stored project with equipment', () => {
    const spec = SAMPLE_JOB.spec;
    const anchors: ProjectCreate['anchors'] = [{ node: 'A1', face: 'south', height: 1.3 }];
    /** The sample's equipment cut to Level 3, which is cast. */
    const level3 = {
      rooms: SAMPLE_JOB.equipment.rooms.filter((r) => r.level === 3),
      pads: SAMPLE_JOB.equipment.pads.filter((p) => p.level === 3),
      units: SAMPLE_JOB.equipment.units.filter((u) => SAMPLE_JOB.equipment.pads.some((p) => p.id === u.pad && p.level === 3)),
    };
    const base = { name: 'Plant building, stored', place: '', spec, anchors };

    it('keeps equipment and floor sheets with a stored project', async () => {
      const store = new MemoryStore();
      const made = await createProject(store, { ...base, equipment: level3, floorSheets: [{ level: 3, codeX: 10.0, codeZ: 6.75 }] });
      const loaded = await loadProject(store, made.id);
      const frame = generateFrame(spec);
      expect(loaded?.elements.slice(0, frame.length)).toEqual(frame);
      expect(loaded?.elements.slice(frame.length)).toEqual(equipmentElements(spec, level3));
      expect(loaded?.elements.length).toBe(frame.length + level3.pads.length + level3.units.length);
      expect(loaded?.anchors.map((a) => a.id)).toEqual(['P1', 'D1', 'F3']);
      expect(loaded?.anchors[2]?.floor?.level).toBe(3);
      expect(loaded?.equipment).toEqual(level3);
      expect(loaded).toEqual(made);
    });

    it('refuses equipment that cannot be built before anything is stored', async () => {
      const store = new MemoryStore();
      const outside = { ...level3, pads: level3.pads.map((p, i) => (i === 0 ? { ...p, x: 40 } : p)) };
      await expect(createProject(store, { ...base, equipment: outside })).rejects.toBeInstanceOf(EquipmentError);
      expect(await store.listProjects()).toEqual([]);
      const pad = level3.pads[0]!;
      await expect(createProject(store, { ...base, equipment: level3, floorSheets: [{ level: 3, codeX: pad.x, codeZ: pad.z }] })).rejects.toBeInstanceOf(AnchorError);
      expect(await store.listProjects()).toEqual([]);
    });

    it('changes nothing for a project without equipment', async () => {
      const store = new MemoryStore();
      const made = await createProject(store, base);
      const loaded = await loadProject(store, made.id);
      const frame = generateFrame(spec);
      expect(loaded?.elements.map((e) => e.id)).toEqual(frame.map((e) => e.id));
      expect(loaded?.anchors.map((a) => a.id)).toEqual(['P1', 'D1']);
      expect(loaded).not.toHaveProperty('equipment');
      expect(loaded).toEqual(made);
    });
  });
});
