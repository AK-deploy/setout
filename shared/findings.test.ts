import { describe, expect, it } from 'vitest';
import { HANDOFF_REASON, handoffFor, handoffReasonKey, STATUS_LABEL, withHandoff, type Finding, type HandoffReasonKey } from './findings';

describe('STATUS_LABEL', () => {
  it('holds the six outcome words exactly', () => {
    expect(STATUS_LABEL).toEqual({
      as_designed: 'No difference seen',
      missing: 'Not built',
      shifted: 'Out of position',
      different: 'Differs from the drawing',
      cannot_judge: 'Cannot judge',
      not_assessed: 'Not assessed',
    });
  });

  it('never calls a pass a match and holds no apostrophe', () => {
    for (const label of Object.values(STATUS_LABEL)) {
      expect(label).not.toMatch(/match/i);
      expect(label).not.toMatch(/['’]/);
    }
  });
});

describe('handoff reasons', () => {
  const base = { n: 1, elementId: 'COL-1', kind: 'column', label: 'Column C2', severity: 'high', why: '', reference: '', note: '' } as const;
  const make = (over: Partial<Finding>): Finding => ({ ...base, status: 'missing', confidence: 0.9, secondLook: 'agreed', ...over }) as Finding;

  const cases: [string, Partial<Finding>, HandoffReasonKey][] = [
    ['pass_low_confidence', { status: 'as_designed', confidence: 0.55, secondLook: 'none' }, 'pass_low_confidence'],
    ['not_assessed', { status: 'not_assessed', confidence: 0, secondLook: 'none' }, 'not_assessed'],
    ['looks_not_settled', { status: 'cannot_judge', confidence: 0.4, secondLook: 'unsure' }, 'looks_not_settled'],
    ['not_clear', { status: 'cannot_judge', confidence: 0.4, secondLook: 'none' }, 'not_clear'],
    ['two_looks_sure', { status: 'missing', confidence: 0.9, secondLook: 'agreed' }, 'two_looks_sure'],
    ['two_looks_unsure', { status: 'shifted', confidence: 0.7, secondLook: 'agreed' }, 'two_looks_unsure'],
    ['one_look_sure', { status: 'missing', confidence: 0.9, secondLook: 'none' }, 'one_look_sure'],
    ['one_look_unsure', { status: 'different', confidence: 0.7, secondLook: 'none' }, 'one_look_unsure'],
    ['second_look_only', { status: 'missing', confidence: 0.7, secondLook: 'raised' }, 'second_look_only'],
  ];

  it.each(cases)('%s: the key and the exact reason', (_name, over, key) => {
    const f = make(over);
    expect(handoffReasonKey(f)).toBe(key);
    expect(handoffFor(f)?.reason).toBe(HANDOFF_REASON[key]);
  });

  it('holds the nine sentences exactly', () => {
    expect(HANDOFF_REASON).toEqual({
      pass_low_confidence: 'The check passed this element, but with low confidence.',
      not_assessed: 'The model gave no answer for this element.',
      looks_not_settled: 'The two looks did not both see a deviation, so no flag is raised and no pass is given.',
      not_clear: 'The photo does not show this element clearly enough to judge.',
      two_looks_sure: 'Both looks see a deviation. A photo check cannot measure it.',
      two_looks_unsure: 'Both looks see a deviation, but not with high confidence.',
      one_look_sure: 'One look sees a deviation. There was no second look. A photo check cannot measure it.',
      one_look_unsure: 'One look sees a deviation, but not with high confidence. There was no second look.',
      second_look_only: 'The first look could not judge. The second look sees a deviation, but not with high confidence.',
    });
  });

  it('gives a pass at 0.95 no handoff and a pass at 0.55 one', () => {
    expect(handoffFor(make({ status: 'as_designed', confidence: 0.95, secondLook: 'none' }))).toBeUndefined();
    expect(handoffFor(make({ status: 'as_designed', confidence: 0.55, secondLook: 'none' }))).toBeDefined();
  });

  it('works the sentence out again from the stored facts', () => {
    const stored = make({ status: 'missing', confidence: 0.9, secondLook: 'none', handoff: { reason: 'Both looks see a deviation. A photo check cannot measure it.', ask: 'x' } });
    expect(withHandoff(stored).handoff?.reason).toBe(HANDOFF_REASON.one_look_sure);
    const stale = make({ status: 'as_designed', confidence: 0.95, secondLook: 'none', handoff: { reason: 'old', ask: 'old' } });
    expect('handoff' in withHandoff(stale)).toBe(false);
  });

  it('keeps the four asks word for word', () => {
    expect(handoffFor(make({ status: 'as_designed', confidence: 0.55, secondLook: 'none' }))?.ask).toBe('Glance at Column C2 on site to confirm it matches the drawing.');
    expect(handoffFor(make({ status: 'not_assessed', confidence: 0, secondLook: 'none' }))?.ask).toBe('Look at Column C2 on site and record whether it matches the drawing.');
    expect(handoffFor(make({ status: 'cannot_judge', confidence: 0.4, secondLook: 'none' }))?.ask).toBe('Check Column C2 on site, or photograph it from closer or from another side and check again.');
    expect(handoffFor(make({ severity: 'high' }))?.ask).toBe('Confirm Column C2 on site today, then take it to the structural engineer or safety officer.');
    expect(handoffFor(make({ severity: 'medium' }))?.ask).toBe('Confirm Column C2 on site before the next trade starts.');
  });
});
