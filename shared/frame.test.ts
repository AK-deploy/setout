import { describe, expect, it } from 'vitest';
import { DEMO_DEFECTS, DEMO_SPEC, SHEET_AHEAD, SHEET_LEFT, applyDefects, demoProject } from './demo.js';
import { SpecError, frameGrids, frameLevels, generateFrame, node, validateSpec } from './frame.js';
import { ELEMENT_KINDS } from './types.js';

describe('frame generator', () => {
  const elements = generateFrame(DEMO_SPEC);
  const byId = new Map(elements.map((e) => [e.id, e]));

  it('gives every element a unique id and a real kind', () => {
    expect(byId.size).toBe(elements.length);
    for (const e of elements) expect(ELEMENT_KINDS).toContain(e.kind);
  });

  it('names grid intersections letter first', () => {
    expect(node(0, 0)).toBe('A1');
    expect(node(2, 1)).toBe('B3');
  });

  it('places grids and levels from the bay widths and storey heights', () => {
    expect(frameGrids(DEMO_SPEC)).toEqual({ gridX: [0, 3.6, 7.8, 11.4], gridZ: [0, 4, 8.5] });
    expect(frameLevels(DEMO_SPEC)).toEqual([0.45, 3.45, 6.45, 9.45, 12.45]);
  });

  it('casts columns for the cast storeys and one lift above', () => {
    const columns = elements.filter((e) => e.kind === 'column');
    expect(columns).toHaveLength(12 * 3);
    const c = byId.get('COL-S1-B2');
    expect(c?.center).toEqual([3.6, 4.95, 4]);
    expect(c?.size).toEqual([0.23, 3, 0.45]);
    expect(c?.props.Size).toBe('230 × 450 mm');
  });

  it('starts ground-storey columns at the ground, not the plinth', () => {
    const c = byId.get('COL-S0-A1');
    expect(c && c.center[1] - c.size[1] / 2).toBeCloseTo(0);
    expect(c && c.center[1] + c.size[1] / 2).toBeCloseTo(3.45);
  });

  it('puts beams and slabs only on cast storeys, tops at floor level', () => {
    expect(elements.filter((e) => e.kind === 'beam')).toHaveLength(17 * 2);
    expect(elements.filter((e) => e.kind === 'slab')).toHaveLength(6 * 2);
    const beam = byId.get('BM-S1-C2-C3');
    expect(beam && beam.center[1] + beam.size[1] / 2).toBeCloseTo(6.45);
    expect(beam?.size).toEqual([4.2, 0.45, 0.23]);
    const slab = byId.get('SLB-S1-B2');
    expect(slab && slab.center[1] + slab.size[1] / 2).toBeCloseTo(6.45);
  });

  it('leaves starter bars above the top columns and guardrails round the working slab', () => {
    expect(elements.filter((e) => e.kind === 'starter_bars')).toHaveLength(12);
    expect(byId.get('STB-S2-A1')?.center[1]).toBeCloseTo(9.9);
    expect(elements.filter((e) => e.kind === 'guardrail')).toHaveLength(3 * 2 + 2 * 2);
  });

  it('keeps every element above the ground and inside the site', () => {
    for (const e of elements) {
      expect(e.center[1] - e.size[1] / 2).toBeGreaterThanOrEqual(-1e-6);
      for (const v of [...e.center, ...e.size]) expect(Number.isFinite(v)).toBe(true);
      for (const s of e.size) expect(s).toBeGreaterThan(0);
    }
  });

  it('runs the scaffold along the chosen face, one bay per element', () => {
    const left = elements.filter((e) => e.kind === 'scaffold');
    expect(left.map((e) => e.id)).toEqual(['SCF-A1-B1', 'SCF-B1-C1']);
    expect(left[0]?.size).toEqual([1, 10.45, 4]);
    expect(left[0]?.center[0]).toBeCloseTo(-1.1);
    const front = generateFrame({ ...DEMO_SPEC, stage: { ...DEMO_SPEC.stage, scaffold: 'front' } }).filter((e) => e.kind === 'scaffold');
    expect(front.map((e) => e.id)).toEqual(['SCF-C1-C2', 'SCF-C2-C3', 'SCF-C3-C4']);
    expect(front[1]?.size).toEqual([4.2, 10.45, 1]);
    expect(generateFrame({ ...DEMO_SPEC, stage: { ...DEMO_SPEC.stage, scaffold: 'none' } }).some((e) => e.kind === 'scaffold')).toBe(false);
  });

  it('is deterministic', () => {
    expect(generateFrame(DEMO_SPEC)).toEqual(elements);
  });

  it('builds nothing but the plinth when nothing is cast', () => {
    const bare = generateFrame({ ...DEMO_SPEC, stage: { ...DEMO_SPEC.stage, castStoreys: 0, columnsAbove: false, brickworkStoreys: 0 } });
    expect(bare).toHaveLength(0);
  });

  it('gives a finished frame no starter bars or props', () => {
    const done = generateFrame({ ...DEMO_SPEC, stage: { ...DEMO_SPEC.stage, castStoreys: 4, columnsAbove: false, brickworkStoreys: 4 } });
    expect(done.some((e) => e.kind === 'starter_bars')).toBe(false);
    expect(done.some((e) => e.kind === 'props')).toBe(false);
    expect(done.filter((e) => e.kind === 'column')).toHaveLength(48);
  });

  it('rejects impossible specs with a plain message', () => {
    expect(() => validateSpec({ ...DEMO_SPEC, baysX: [] })).toThrow(SpecError);
    expect(() => validateSpec({ ...DEMO_SPEC, baysX: [0.4] })).toThrow(/Bay width/);
    expect(() => validateSpec({ ...DEMO_SPEC, stage: { ...DEMO_SPEC.stage, castStoreys: 9 } })).toThrow(/Cast storeys/);
    expect(() => validateSpec({ ...DEMO_SPEC, stage: { ...DEMO_SPEC.stage, brickworkStoreys: 3 } })).toThrow(/Brickwork/);
    expect(() => validateSpec({ ...DEMO_SPEC, plinth: Number.NaN })).toThrow(SpecError);
  });
});

describe('demo site', () => {
  const project = demoProject();

  it('has four upright sheets and a desk sheet', () => {
    expect(project.anchors.map((a) => a.id)).toEqual(['P1', 'P2', 'P3', 'P4', 'D1']);
    for (const a of project.anchors.filter((x) => x.kind === 'upright')) {
      expect(a.stand).toBeDefined();
      const eye = a.stand?.eye ?? [0, 0, 0];
      // The sheet is 1.5 m ahead of the person and 0.6 m to their left, and faces them.
      expect(Math.hypot(a.position[0] - eye[0], a.position[2] - eye[2])).toBeCloseTo(Math.hypot(SHEET_AHEAD, SHEET_LEFT), 5);
      expect(a.position[1]).toBeCloseTo(eye[1] - 0.3, 6);
      const toEye = Math.atan2(eye[0] - a.position[0], eye[2] - a.position[2]);
      expect(a.yaw).toBeCloseTo(toEye, 6);
    }
  });

  it('plants every defect on an element that exists in the design', () => {
    const ids = new Set(project.elements.map((e) => e.id));
    for (const d of DEMO_DEFECTS) expect(ids.has(d.elementId), d.elementId).toBe(true);
    expect(new Set(DEMO_DEFECTS.map((d) => d.elementId)).size).toBe(DEMO_DEFECTS.length);
  });

  it('applies the defects to make the as-built site', () => {
    const built = applyDefects(project.elements, DEMO_DEFECTS);
    const missing = DEMO_DEFECTS.filter((d) => d.kind === 'missing');
    expect(built).toHaveLength(project.elements.length - missing.length);
    const byId = new Map(built.map((e) => [e.id, e]));
    expect(byId.has('COL-S2-B3')).toBe(false);
    expect(byId.get('COL-S0-C2')?.center[0]).toBeCloseTo(3.6 + 0.4);
    const beam = byId.get('BM-S1-C2-C3');
    expect(beam?.size[1]).toBeCloseTo(0.23);
    expect(beam && beam.center[1] + beam.size[1] / 2).toBeCloseTo(6.45);
  });

  it('does not change the design when defects are applied', () => {
    const before = JSON.stringify(project.elements);
    applyDefects(project.elements, DEMO_DEFECTS);
    expect(JSON.stringify(project.elements)).toBe(before);
  });
});

describe('schedule lines in an element\'s data', () => {
  const first = (els: ReturnType<typeof generateFrame>, kind: string) => els.find((e) => e.kind === kind);

  it('the demo block is unchanged', () => {
    const els = generateFrame(DEMO_SPEC);
    expect(first(els, 'column')?.props).toEqual({
      Size: '230 × 450 mm',
      Concrete: 'M25',
      Steel: 'Fe 500D',
      'Main bars': '4 nos. 16 mm + 4 nos. 12 mm',
      Ties: '8 mm @ 150 c/c, 100 c/c near joints',
      'Clear cover': '40 mm',
      'Top level': '+3.450 m',
    });
    expect(first(els, 'beam')?.props).toEqual({
      Size: '230 × 450 mm',
      Concrete: 'M25',
      Steel: 'Fe 500D',
      'Main bars': '2 nos. 16 mm top, 3 nos. 16 mm bottom',
      Stirrups: '8 mm @ 150 c/c',
      'Clear cover': '25 mm',
      'Top level': '+3.450 m',
      Span: '3600 mm',
    });
    expect(first(els, 'slab')?.props).toEqual({
      Thickness: '125 mm',
      Concrete: 'M25',
      Steel: 'Fe 500D',
      Bars: '8 mm @ 150 c/c both ways',
      'Clear cover': '20 mm',
      'Top level': '+3.450 m',
      Bay: '3600 × 4000 mm',
    });
  });

  it('an empty line is left out', () => {
    const els = generateFrame({ ...DEMO_SPEC, columnTies: '', beamBars: '  ', slabBars: '' });
    expect(first(els, 'column')?.props).not.toHaveProperty('Ties');
    expect(first(els, 'column')?.props).toHaveProperty('Main bars');
    expect(first(els, 'beam')?.props).not.toHaveProperty('Main bars');
    expect(first(els, 'plinth_beam')?.props).not.toHaveProperty('Main bars');
    expect(first(els, 'slab')?.props).not.toHaveProperty('Bars');
    expect(els.length).toBe(generateFrame(DEMO_SPEC).length);
  });
});
