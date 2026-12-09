import { describe, expect, it } from 'vitest';
import type { CheckRun, Mark, RunView } from '../../../../shared/api';
import { demoProject } from '../../../../shared/demo';
import type { Finding } from '../../../../shared/findings';
import type { Project } from '../../../../shared/types';
import { hasDepth, outlineMarks, planGrid, planMarkOf, ringItems, scaleOfRun, viewpointOfRun } from './run';

const hull: Mark['hull'] = [
  [0.1, 0.1],
  [0.3, 0.1],
  [0.2, 0.3],
];

function mark(n: number, depth?: number): Mark {
  return { n, elementId: `E${n}`, box: [0.1, 0.1, 0.3, 0.3], hull, area: 0.04, ...(depth !== undefined ? { depth } : {}) };
}

function finding(n: number, kind: Finding['kind'], status: Finding['status']): Finding {
  return {
    n,
    elementId: `E${n}`,
    kind,
    label: `Element ${n}`,
    status,
    confidence: 0.5,
    note: '',
    severity: 'low',
    why: '',
    reference: '',
    secondLook: 'not_needed',
  } as unknown as Finding;
}

const view: RunView = { focalPx: 900, atM: 6, eye: [4, -3], towards: [0, 1], outlineErrorCm: 12 };

function run(over: Partial<CheckRun> = {}): CheckRun {
  return {
    id: 'r1',
    anchorId: 'P1',
    source: 'upload',
    marks: [mark(1, 12), mark(2, 8), mark(3, 15)],
    findings: [finding(1, 'column', 'missing'), finding(2, 'beam', 'cannot_judge'), finding(3, 'wall', 'shifted')],
    view,
    ...over,
  } as unknown as CheckRun;
}

describe('ringItems', () => {
  it('keeps the order of need, marks cannot_judge and uses the caller label', () => {
    const items = ringItems(run(), [3, 2], (f) => `plate ${f.n}`);
    expect(items.map((i) => i.n)).toEqual([3, 2]);
    expect(items.map((i) => i.cannot)).toEqual([false, true]);
    expect(items.map((i) => i.label)).toEqual(['plate 3', 'plate 2']);
    expect(items[0]!.hull).toBe(hull);
    expect(items[0]!.box).toEqual([0.1, 0.1, 0.3, 0.3]);
  });

  it('leaves out a number with no mark', () => {
    expect(ringItems(run(), [9, 1], () => 'x').map((i) => i.n)).toEqual([1]);
  });
});

describe('outlineMarks and hasDepth', () => {
  it('joins each mark to the kind of its finding and keeps its depth', () => {
    expect(outlineMarks(run()).map((m) => [m.n, m.kind, m.depth])).toEqual([
      [1, 'column', 12],
      [2, 'beam', 8],
      [3, 'wall', 15],
    ]);
  });

  it('takes the kind from the project when the run holds no finding', () => {
    const project = { elements: [{ id: 'E1', kind: 'column' }, { id: 'E2', kind: 'beam' }] } as unknown as Pick<Project, 'elements'>;
    const bare = run({ findings: [] });
    expect(outlineMarks(bare)).toEqual([]);
    expect(outlineMarks(bare, project).map((m) => [m.n, m.kind, m.depth])).toEqual([
      [1, 'column', 12],
      [2, 'beam', 8],
    ]);
  });

  it('gives the same outlines with and without the project when the run holds findings', () => {
    const project = { elements: [{ id: 'E1', kind: 'slab' }] } as unknown as Pick<Project, 'elements'>;
    expect(outlineMarks(run(), project)).toEqual(outlineMarks(run()));
  });

  it('is false when one mark lacks depth, true when all have it', () => {
    expect(hasDepth(run())).toBe(true);
    expect(hasDepth(run({ marks: [mark(1, 12), mark(2), mark(3, 15)] }))).toBe(false);
  });
});

describe('scaleOfRun', () => {
  it('gives an upload its error figure', () => {
    expect(scaleOfRun(run())).toEqual({ focalPx: 900, atM: 6, errorCm: 12 });
  });

  it('gives a virtual run no error figure even when it carries one', () => {
    expect(scaleOfRun(run({ source: 'virtual' }))).toEqual({ focalPx: 900, atM: 6 });
    expect('errorCm' in scaleOfRun(run({ source: 'live' }))!).toBe(false);
  });

  it('is undefined for a run with no view', () => {
    expect(scaleOfRun(run({ view: undefined }))).toBeUndefined();
  });
});

describe('viewpointOfRun', () => {
  it('carries the sheet id as its label', () => {
    expect(viewpointOfRun(run())).toEqual({ at: [4, -3], towards: [0, 1], label: 'P1' });
  });

  it('is undefined for a run with no view', () => {
    expect(viewpointOfRun(run({ view: undefined }))).toBeUndefined();
  });

  it('is undefined for a camera looking straight down', () => {
    expect(viewpointOfRun(run({ view: { ...view, towards: [0, 0] } }))).toBeUndefined();
  });
});

describe('planGrid and planMarkOf', () => {
  it('names the demo lines 1 to 4 and A to C', () => {
    const g = planGrid(demoProject());
    expect(g.gridX.map((l) => l.name)).toEqual(['1', '2', '3', '4']);
    expect(g.gridZ.map((l) => l.name)).toEqual(['A', 'B', 'C']);
  });

  it('gives the footprint of COL-S2-B3', () => {
    const el = demoProject().elements.find((e) => e.id === 'COL-S2-B3');
    expect(el).toBeDefined();
    const m = planMarkOf(el!);
    expect(m.x).toBeCloseTo(7.685, 3);
    expect(m.z).toBeCloseTo(3.775, 3);
    expect(m.w).toBeCloseTo(0.23, 3);
    expect(m.d).toBeCloseTo(0.45, 3);
  });
});
