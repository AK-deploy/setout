import { describe, expect, it } from 'vitest';
import type { Mark } from '../shared/api.js';
import { demoProject } from '../shared/demo.js';
import type { Judgement, LookStatus, MarkedElement } from '../shared/repair.js';
import { VERIFY, VIEWS, cropRegion, mergeLooks, planSecondLooks } from './verify.js';

const project = demoProject();
const me = (n: number, id: string): MarkedElement => {
  const element = project.elements.find((e) => e.id === id);
  if (!element) throw new Error(id);
  const mark: Mark = { n, elementId: id, box: [0.4, 0.4, 0.5, 0.6], area: 0.02, hull: [[0.4, 0.4], [0.5, 0.4], [0.5, 0.6], [0.4, 0.6]] };
  return { mark, element };
};
const j = (n: number, status: LookStatus, confidence: number): Judgement => ({ n, status, confidence, note: 'seen' });

describe('planSecondLooks', () => {
  const marked = [me(1, 'WAL-S0-A2-A3'), me(2, 'COL-S0-C2'), me(3, 'GRD-S1-C1-C2'), me(4, 'BM-S1-C2-C3')];

  it('looks again at every flag and every “Cannot judge”, safety and structure first', () => {
    const first = new Map([
      [1, j(1, 'missing', 0.9)],
      [2, j(2, 'missing', 0.7)],
      [3, j(3, 'cannot_judge', 0.3)],
      [4, j(4, 'as_designed', 0.9)],
    ]);
    expect(planSecondLooks(marked, first).map((m) => m.mark.n)).toEqual([3, 2, 1]);
  });

  it('caps the number of second looks', () => {
    const many = Array.from({ length: 40 }, (_, i) => me(i + 1, 'COL-S0-C2'));
    const first = new Map(many.map((m) => [m.mark.n, j(m.mark.n, 'missing', 0.9)]));
    expect(planSecondLooks(many, first)).toHaveLength(VERIFY.maxSecondLooks);
  });

  it('skips elements the first look passed or never answered', () => {
    expect(planSecondLooks(marked, new Map([[4, j(4, 'as_designed', 0.9)]]))).toEqual([]);
    expect(planSecondLooks(marked, new Map())).toEqual([]);
  });
});

describe('cropRegion', () => {
  it('centres on the element and stays inside the frame', () => {
    const r = cropRegion([0.45, 0.45, 0.55, 0.55]);
    expect(r[2] - r[0]).toBeCloseTo(0.1 * VIEWS.close.scale);
    expect((r[0] + r[2]) / 2).toBeCloseTo(0.5);
    const corner = cropRegion([0.95, 0.0, 1.0, 0.04]);
    expect(corner[2]).toBeCloseTo(1);
    expect(corner[1]).toBeCloseTo(0);
    expect(corner[2] - corner[0]).toBeCloseTo(VIEWS.close.min);
    expect(cropRegion([0, 0, 1, 1])).toEqual([0, 0, 1, 1]);
  });

  it('shows more of the frame on the wide view', () => {
    const box: [number, number, number, number] = [0.45, 0.45, 0.55, 0.55];
    const close = cropRegion(box, 'close');
    const wide = cropRegion(box, 'wide');
    expect(wide[2] - wide[0]).toBeGreaterThan((close[2] - close[0]) * 1.25);
    expect(wide[0]).toBeLessThan(close[0]);
  });
});

describe('mergeLooks', () => {
  it('keeps a flag the second look agrees with, averaging confidence', () => {
    const m = mergeLooks(j(1, 'missing', 0.7), j(1, 'missing', 0.9));
    expect(m.secondLook).toBe('agreed');
    expect(m.judgement.status).toBe('missing');
    expect(m.judgement.confidence).toBeCloseTo(0.8);
  });

  it('keeps the close-up’s note when both see the element missing', () => {
    const first = { ...j(1, 'missing', 0.7), note: 'Close-up note.' };
    const m = mergeLooks(first, { ...j(1, 'missing', 0.8), note: 'Wide note.' });
    expect(m).toMatchObject({ secondLook: 'agreed', judgement: { status: 'missing', note: 'Close-up note.' } });
  });

  it('never clears a flag quietly: when the looks disagree a person decides', () => {
    for (const confidence of [0.6, 0.85, 0.99]) {
      const m = mergeLooks(j(1, 'missing', 0.9), j(1, 'as_designed', confidence));
      expect(m).toMatchObject({ secondLook: 'disagreed', judgement: { status: 'cannot_judge' } });
      expect(m.judgement.confidence).toBeLessThanOrEqual(0.55);
      expect(m.judgement.note).toMatch(/the two looks disagree/);
    }
    const unsure = mergeLooks(j(1, 'missing', 0.9), j(1, 'cannot_judge', 0.4));
    expect(unsure.secondLook).toBe('unsure');
    expect(unsure.judgement.note).toMatch(/could not tell/);
  });

  it('shows a flag whose second look failed as “Cannot judge”, never as a confirmed flag', () => {
    const m = mergeLooks(j(1, 'missing', 0.95), 'failed');
    expect(m).toMatchObject({ secondLook: 'unfinished', judgement: { status: 'cannot_judge' } });
    expect(m.judgement.note).toMatch(/second look did not finish/);
  });

  it('settles a “Cannot judge” only on a decisive second look', () => {
    expect(mergeLooks(j(1, 'cannot_judge', 0.3), j(1, 'as_designed', 0.9))).toMatchObject({ secondLook: 'cleared', judgement: { status: 'as_designed' } });
    const raised = mergeLooks(j(1, 'cannot_judge', 0.3), j(1, 'missing', 0.95));
    expect(raised).toMatchObject({ secondLook: 'raised', judgement: { status: 'missing', confidence: VERIFY.raisedCap } });
    expect(mergeLooks(j(1, 'cannot_judge', 0.3), j(1, 'missing', 0.6))).toMatchObject({ secondLook: 'unsure', judgement: { status: 'cannot_judge' } });
    expect(mergeLooks(j(1, 'cannot_judge', 0.3), 'failed')).toMatchObject({ judgement: { status: 'cannot_judge' } });
  });

  it('leaves a pass alone', () => {
    expect(mergeLooks(j(1, 'as_designed', 0.9), j(1, 'missing', 0.99))).toMatchObject({ secondLook: 'none', judgement: { status: 'as_designed' } });
  });
});
