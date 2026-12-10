import { describe, expect, it } from 'vitest';
import type { CheckRun, Mark, RunView } from '../../../../shared/api';
import { demoProject } from '../../../../shared/demo';
import type { Finding } from '../../../../shared/findings';
import type { Project } from '../../../../shared/types';
import { hasDepth, outlineMarks, planGrid, planMarkOf, ringItems, scaleOfRun, storeyGroups, viewpointOfRun } from './run';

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

describe('ring item of a pass', () => {
  it('an as_designed finding is ok, a missing finding carries no ok', () => {
    const r = run({ findings: [finding(1, 'column', 'as_designed'), finding(2, 'column', 'missing'), finding(3, 'wall', 'shifted')] });
    const items = ringItems(r, [1, 2, 3], () => 'x');
    expect(items[0]!.ok).toBe(true);
    expect('ok' in items[1]!).toBe(false);
    expect('ok' in items[2]!).toBe(false);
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

describe('storeyGroups', () => {
  const project = demoProject();
  const marksOf = (): Mark[] => project.elements.map((el, i) => ({ n: i + 1, elementId: el.id, box: [0.1, 0.1, 0.3, 0.3], hull, area: 0.04 }));
  const numberOf = (id: string): number => project.elements.findIndex((e) => e.id === id) + 1;
  const front: RunView = { focalPx: 1248, atM: 19, eye: [-4.5, 21.5], towards: [0.503, -0.864] };
  const groups = (v: RunView | undefined, need: readonly number[] = [], p: Pick<Project, 'elements'> | null = project) =>
    storeyGroups({ marks: marksOf(), ...(v ? { view: v } : {}) } as unknown as Pick<CheckRun, 'marks' | 'view'>, p ?? undefined, need);

  it('gives the frame on line C and line 1 for each storey, the lowest first', () => {
    const g = groups(front);
    expect(g.ok).toBe(true);
    if (g.ok) expect(g.storeys.map((l) => l.length)).toEqual([16, 11, 6]);
  });

  it('adds a ringed frame member that stands off the faces', () => {
    const g = groups(front, [numberOf('COL-S2-B3')]);
    expect(g.ok && g.storeys[2]!.length).toBe(7);
    if (g.ok) expect(g.storeys[2]).toContain(numberOf('COL-S2-B3'));
  });

  it('takes the faces toward the eye: line C and line 4 from the right', () => {
    const g = groups({ ...front, eye: [17.6, 14.2] });
    expect(g.ok).toBe(true);
    if (!g.ok) return;
    const x = (n: number) => project.elements[n - 1]!.center;
    for (const n of g.storeys.flat()) {
      const [cx, , cz] = x(n);
      expect(Math.abs(cx - 11.4) <= 0.05 || Math.abs(cz - 8.5) <= 0.05).toBe(true);
    }
    const left = groups(front);
    expect(g.ok && left.ok && g.storeys.flat().join()).not.toBe(left.ok ? left.storeys.flat().join() : '');
  });

  it('never lists a slab or a guardrail, ringed or not', () => {
    const slab = project.elements.find((e) => e.kind === 'slab')!;
    const rail = project.elements.find((e) => e.kind === 'guardrail')!;
    const g = groups(front, [numberOf(slab.id), numberOf(rail.id)]);
    expect(g.ok && g.storeys.flat().includes(numberOf(slab.id))).toBe(false);
    expect(g.ok && g.storeys.flat().includes(numberOf(rail.id))).toBe(false);
  });

  it('says why it cannot: no project, no view, no column', () => {
    expect(groups(front, [], null)).toEqual({ ok: false, reason: 'no_project' });
    expect(groups(undefined)).toEqual({ ok: false, reason: 'no_view' });
    expect(groups(front, [], { elements: project.elements.filter((e) => e.kind !== 'column') })).toEqual({ ok: false, reason: 'no_frame' });
  });
});
