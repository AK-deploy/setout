import { describe, expect, it } from 'vitest';
import type { Decision, Finding, FindingStatus } from '../../../../shared/findings';
import { footPlan } from './decide';
import { paths } from '../../lib/router';
import { sendingLinks } from '../sending';
import { issuePath, reportPath, resultOf } from './model';

function finding(n: number, status: FindingStatus, over: Partial<Finding> = {}): Finding {
  const deviation = status === 'missing' || status === 'shifted' || status === 'different';
  return {
    n,
    elementId: `E${n}`,
    kind: 'column',
    label: `Column B${n} · second floor`,
    status,
    confidence: status === 'not_assessed' ? 0 : 0.95,
    note: '',
    severity: deviation ? 'high' : 'none',
    why: '',
    reference: '',
    secondLook: 'none',
    ...over,
  };
}

const decision = (verdict: Decision['verdict']): Decision => ({ verdict, at: '2026-12-08T10:12:00Z' });
const plan = (f: Finding, others: Finding[] = [], issue = false) => footPlan(f, resultOf({ mode: 'live', findings: [f, ...others] }), { issue });

describe('an undecided deviation', () => {
  it('high severity: the person is asked to confirm on site, both decisions, both lines', () => {
    const p = plan(finding(19, 'missing'));
    expect(p.ask).toBe('personAsk');
    expect(p.other).toEqual({ kind: 'falseAlarm' });
    expect(p.main).toEqual({ kind: 'confirm' });
    expect(p.after).toEqual(['eitherUndone', 'nothingSent']);
  });

  it('medium severity: the other ask', () => {
    expect(plan(finding(68, 'different', { severity: 'medium' })).ask).toBe('personAskMedium');
  });
});

describe('cannot judge', () => {
  it('offers to check again and to confirm on site, with no lines under', () => {
    const p = plan(finding(56, 'cannot_judge', { severity: 'high' }));
    expect(p.ask).toBe('personAskCannot');
    expect(p.other).toEqual({ kind: 'again' });
    expect(p.main).toEqual({ kind: 'confirmOnSite' });
    expect(p.after).toEqual([]);
  });
});

describe('confirmed', () => {
  const confirmed = () => finding(19, 'missing', { decision: decision('confirmed') });
  const open = () => finding(68, 'different', { severity: 'medium' });

  it('issue page ready, 68 still open: draft the issue, with next 68 beside it', () => {
    const p = plan(confirmed(), [open()], true);
    expect(p.main).toEqual({ kind: 'issue' });
    expect(p.other).toEqual({ kind: 'next', n: 68 });
    expect(p.after).toEqual(['nothingSent']);
    expect(p.ask).toBeUndefined();
  });

  it('not ready: the way on is the main button', () => {
    const p = plan(confirmed(), [open()]);
    expect(p.main).toEqual({ kind: 'next', n: 68 });
    expect(p.other).toBeUndefined();
    expect(p.after).toEqual([]);
  });

  it('nothing left and not ready: back', () => {
    expect(plan(confirmed()).main).toEqual({ kind: 'back' });
  });

  it('nothing left and ready: the issue alone', () => {
    const p = plan(confirmed(), [], true);
    expect(p.main).toEqual({ kind: 'issue' });
    expect(p.other).toBeUndefined();
  });
});

describe('dismissed', () => {
  const dismissed = () => finding(19, 'missing', { decision: decision('dismissed') });

  it('goes on to the next, with no other button and no issue even when ready', () => {
    const p = plan(dismissed(), [finding(68, 'different', { severity: 'medium' })], true);
    expect(p.main).toEqual({ kind: 'next', n: 68 });
    expect(p.other).toBeUndefined();
    expect(p.after).toEqual([]);
  });

  it('goes back when none is left', () => {
    expect(plan(dismissed(), [], true).main).toEqual({ kind: 'back' });
  });
});

describe('the rest', () => {
  it('a pass offers nothing', () => {
    const p = plan(finding(3, 'as_designed'));
    expect(p.main).toBeUndefined();
    expect(p.other).toBeUndefined();
    expect(p.ask).toBeUndefined();
  });

  it('a finding not assessed offers to check again, and no decision', () => {
    const p = plan(finding(4, 'not_assessed'));
    expect(p.main).toEqual({ kind: 'again' });
    expect(p.other).toBeUndefined();
    expect(p.after).toEqual([]);
  });
});

describe('the addresses result builds are the ones sending reads', () => {
  it('the issue and the day report', () => {
    expect(issuePath(paths.check('k3f9a2c7'), 19)).toBe(sendingLinks.issue('k3f9a2c7', 19));
    expect(reportPath('shanti-a')).toBe(sendingLinks.report('shanti-a'));
  });
});
