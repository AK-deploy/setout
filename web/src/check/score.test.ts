import { describe, expect, it } from 'vitest';
import { DEMO_DEFECTS } from '../../../shared/demo';
import type { Finding, FindingStatus } from '../../../shared/findings';
import { scoreCheck } from './score';

let n = 0;
function finding(elementId: string, status: FindingStatus, confidence = 0.95): Finding {
  n++;
  return {
    n,
    elementId,
    kind: 'column',
    label: elementId,
    status,
    confidence,
    note: '',
    severity: 'major',
    why: '',
    reference: '',
    secondLook: 'none',
  } as unknown as Finding;
}

const MISSING = ['COL-S2-B3', 'GRD-S1-C1-C2', 'SLB-S1-B2', 'CHJ-S0-C2-C3', 'STB-S2-B3'];
const PASSED = ['COL-S0-C2', 'BM-S1-C2-C3', 'COL-S1-A4'];
const inView = new Set([...MISSING, ...PASSED]);

describe('the score of a virtual-site check', () => {
  it('the measured run', () => {
    const findings = [
      ...MISSING.map((id) => finding(id, 'missing')),
      ...PASSED.map((id) => finding(id, 'as_designed')),
      finding('COL-S0-A1', 'as_designed'),
      finding('COL-S0-B1', 'as_designed'),
    ];
    const score = scoreCheck(findings, DEMO_DEFECTS, inView);
    expect(score.caught.map((c) => c.defect.elementId).sort()).toEqual([...MISSING].sort());
    expect(score.missed.map((c) => c.defect.elementId).sort()).toEqual([...PASSED].sort());
    expect(score.unsure).toHaveLength(0);
    expect(score.falseAlarms).toHaveLength(0);
    expect(score.notMarked).toHaveLength(0);
    expect(score.correctPasses).toBe(2);
  });

  it('a planted defect the model would not judge is unsure, not caught or missed', () => {
    const score = scoreCheck([finding('COL-S0-C2', 'cannot_judge', 0)], DEMO_DEFECTS, new Set(['COL-S0-C2']));
    expect(score.unsure).toHaveLength(1);
    expect(score.caught).toHaveLength(0);
    expect(score.missed).toHaveLength(0);
  });

  it('a planted defect in view that is not among the findings is not marked', () => {
    const score = scoreCheck([], DEMO_DEFECTS, new Set(['COL-S0-C2']));
    expect(score.notMarked.map((d) => d.elementId)).toEqual(['COL-S0-C2']);
  });

  it('a planted defect out of view is not counted at all', () => {
    const score = scoreCheck([], DEMO_DEFECTS, new Set());
    expect(score.notMarked).toHaveLength(0);
  });

  it('a flag on a sound element is a false alarm', () => {
    const score = scoreCheck([finding('COL-S0-A1', 'shifted')], DEMO_DEFECTS, new Set(['COL-S0-A1']));
    expect(score.falseAlarms).toHaveLength(1);
    expect(score.caught).toHaveLength(0);
    expect(score.correctPasses).toBe(0);
  });
});
