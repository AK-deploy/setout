import { describe, expect, it } from 'vitest';
import { DEMO_DEFECTS } from '../../shared/demo.js';
import type { FindingStatus } from '../../shared/findings.js';
import { countDefect, scoreStructureView, type DefectCount, type ScoredFinding } from './structure.js';

function finding(elementId: string, status: FindingStatus, extra: Partial<ScoredFinding> = {}): ScoredFinding {
  return { n: 1, elementId, status, confidence: 0.95, secondLook: 'none', ...extra };
}
const defect = (id: string) => DEMO_DEFECTS.find((d) => d.id === id)!;

describe('structure scoring', () => {
  it('a Round 1 pass claims everything', () => {
    expect(countDefect(defect('D02'), finding('COL-S0-C2', 'as_designed'))).toBe('passed_wrongly');
    expect(countDefect(defect('D01'), finding('COL-S2-B3', 'as_designed'))).toBe('passed_wrongly');
  });

  it('a repaired pass is wrong only for an element that is not built', () => {
    const seen = { basis: 'seen_by_eye' };
    expect(countDefect(defect('D02'), finding('COL-S0-C2', 'as_designed', seen))).toBe('not_checked');
    expect(countDefect(defect('D01'), finding('COL-S2-B3', 'as_designed', seen))).toBe('passed_wrongly');
    expect(countDefect(defect('D03'), finding('BM-S1-C2-C3', 'as_designed', seen))).toBe('not_checked');
  });

  it('a flag is a catch', () => {
    expect(countDefect(defect('D01'), finding('COL-S2-B3', 'missing'))).toBe('caught');
    expect(countDefect(defect('D02'), finding('COL-S0-C2', 'shifted'))).toBe('caught');
    expect(countDefect(defect('D03'), finding('BM-S1-C2-C3', 'different'))).toBe('caught');
  });

  it('a hand-off is neither', () => {
    expect(countDefect(defect('D02'), finding('COL-S0-C2', 'cannot_judge'))).toBe('handed');
    expect(countDefect(defect('D02'), finding('COL-S0-C2', 'as_designed', { confidence: 0.55, handoff: { reason: 'low' } }))).toBe('handed');
    expect(countDefect(defect('D02'), finding('COL-S0-C2', 'not_assessed', { confidence: 0 }))).toBe('not_assessed');
  });

  it('every planted defect ends in exactly one count', () => {
    const statuses: FindingStatus[] = ['missing', 'shifted', 'different', 'as_designed', 'cannot_judge', 'not_assessed'];
    const findings = DEMO_DEFECTS.map((d, i) => finding(d.elementId, statuses[i % statuses.length]!, { n: i + 1 }));
    const score = scoreStructureView(findings);
    expect(score.planted).toHaveLength(11);
    const tally: Record<DefectCount, number> = { caught: 0, handed: 0, passed_wrongly: 0, not_checked: 0, not_assessed: 0 };
    for (const row of score.planted) tally[row.count] += 1;
    expect(Object.values(tally).reduce((a, b) => a + b, 0)).toBe(11);
    expect(score.plantedNotInCheck).toEqual([]);
  });

  it('counts false alarms over the sound elements', () => {
    const score = scoreStructureView([
      finding('COL-S0-A1', 'missing', { n: 1 }),
      finding('COL-S0-B1', 'as_designed', { n: 2 }),
      finding('COL-S0-C1', 'cannot_judge', { n: 3 }),
    ]);
    expect(score.sound).toBe(3);
    expect(score.falseAlarms).toEqual([{ n: 1, elementId: 'COL-S0-A1', status: 'missing', confidence: 0.95 }]);
    expect(score.planted).toEqual([]);
  });

  it('leaves out a planted defect the check did not look at', () => {
    const score = scoreStructureView([finding('COL-S2-B3', 'missing'), finding('COL-S0-C2', 'shifted', { n: 2 })]);
    expect(score.planted).toHaveLength(2);
    expect(score.plantedNotInCheck).toEqual(['D03', 'D04', 'D05', 'D06', 'D07', 'D08', 'D09', 'D10', 'D11']);
  });
});
