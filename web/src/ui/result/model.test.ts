import { describe, expect, it } from 'vitest';
import { demoProject } from '../../../../shared/demo';
import type { CheckRun } from '../../../../shared/api';
import type { Finding, FindingStatus, SecondLook, Severity } from '../../../../shared/findings';
import { ELEMENT_KINDS, type ElementKind } from '../../../../shared/types';
import { paths } from '../../lib/router';
import { sendingLinks } from '../sending';
import {
  againPath, askKey, findingMode, findingNames, findingPath, issuePath, mainStep, nextToDecide, notAssessedWhy, recordPath, reportPath, resultOf, sheetName, showsReason,
} from './model';

/** The item at an index; a missing one fails the test. */
function nth<T>(list: readonly T[], i: number): T {
  const item = list[i];
  if (item === undefined) throw new Error(`no item at ${i}`);
  return item;
}

let counter = 0;
function finding(status: FindingStatus, over: Partial<Finding> = {}): Finding {
  counter += 1;
  const deviation = status === 'missing' || status === 'shifted' || status === 'different';
  return {
    n: counter,
    elementId: `E${counter}`,
    kind: 'column',
    label: `Column B${counter} · second floor`,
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
const many = (n: number, status: FindingStatus, over: Partial<Finding> = {}) => Array.from({ length: n }, () => finding(status, over));
const live = (findings: Finding[]): Pick<CheckRun, 'mode' | 'findings'> => ({ mode: 'live', findings });
const decided = (f: Finding): Finding => ({ ...f, decision: { verdict: 'confirmed', at: '2026-12-08T10:00:00Z' } });

const hardCheck = () => [
  ...many(5, 'missing'),
  ...many(1, 'shifted', { severity: 'medium' }),
  ...many(1, 'different', { severity: 'medium' }),
  ...many(3, 'cannot_judge', { confidence: 0.4 }),
  finding('as_designed', { confidence: 0.55 }),
  ...many(39, 'not_assessed'),
  ...many(26, 'as_designed'),
];

describe('the measured check', () => {
  it('5 missing and 70 passes', () => {
    const v = resultOf(live([...many(5, 'missing'), ...many(70, 'as_designed')]));
    expect(v.state).toBe('review');
    expect(v.counts.needPerson).toBe(5);
    expect(v.need).toHaveLength(5);
    expect(v.groups).toHaveLength(1);
    expect(v.same).toHaveLength(70);
    expect(v.undecided).toHaveLength(5);
  });
});

describe('the hard check', () => {
  it('11 + 39 + 26 = 76', () => {
    const v = resultOf(live(hardCheck()));
    expect(v.need).toHaveLength(11);
    expect(v.notAssessed).toHaveLength(39);
    expect(v.same).toHaveLength(26);
    expect(v.need.length + v.notAssessed.length + v.same.length).toBe(76);
    expect(v.groups.reduce((s, g) => s + g.items.length, 0)).toBe(11);
    expect(v.groups.map((g) => g.status)).toEqual(['missing', 'shifted', 'different', 'cannot_judge', 'as_designed']);
    expect(v.undecided).toHaveLength(10);
  });
});

describe('nothing to review', () => {
  it('75 passes', () => {
    const v = resultOf(live(many(75, 'as_designed')));
    expect(v.state).toBe('none');
    expect(mainStep(v)).toEqual({ kind: 'another' });
  });
});

describe('no model', () => {
  it('reads no finding', () => {
    const v = resultOf({ mode: 'standin', findings: many(4, 'missing') });
    expect(v.state).toBe('no_model');
    expect(v.counts.total).toBe(0);
    expect([v.need, v.groups, v.notAssessed, v.same, v.sameByKind, v.undecided].every((l) => l.length === 0)).toBe(true);
    expect(mainStep(v)).toEqual({ kind: 'save' });
  });
});

describe('the main step', () => {
  it('start, next and report', () => {
    const base = many(3, 'missing');
    const none = resultOf(live(base));
    expect(mainStep(none)).toEqual({ kind: 'start', n: nth(none.need, 0).n });
    const one = resultOf(live([decided(nth(base, 0)), nth(base, 1), nth(base, 2)]));
    expect(mainStep(one)).toEqual({ kind: 'next', n: nth(one.undecided, 0).n });
    const all = resultOf(live(base.map(decided)));
    expect(mainStep(all)).toEqual({ kind: 'report' });
  });
  it('stays at start when only low-confidence passes are there', () => {
    const v = resultOf(live([finding('as_designed', { confidence: 0.55 })]));
    expect(v.state).toBe('review');
    expect(mainStep(v)).toEqual({ kind: 'start', n: nth(v.need, 0).n });
  });
  it('keeps the headline count when a decision is made', () => {
    const base = many(3, 'missing');
    expect(resultOf(live(base.map(decided))).need).toHaveLength(3);
  });
});

describe('next to decide', () => {
  it('wraps to an earlier one and ends when none is left', () => {
    const base = many(3, 'missing');
    const v = resultOf(live([nth(base, 0), decided(nth(base, 1)), nth(base, 2)]));
    const order = v.need.map((f) => f.n);
    const last = nth(v.undecided, v.undecided.length - 1);
    expect(order).toContain(last.n);
    expect(nextToDecide(v, last.n)?.n).toBe(nth(v.undecided, 0).n);
    expect(nextToDecide(v)?.n).toBe(nth(v.undecided, 0).n);
    const one = resultOf(live([decided(nth(base, 0)), decided(nth(base, 1)), nth(base, 2)]));
    expect(nextToDecide(one, nth(one.undecided, 0).n)).toBeUndefined();
  });
  it('goes forward in review order first', () => {
    const v = resultOf(live(many(3, 'missing')));
    expect(nextToDecide(v, nth(v.need, 0).n)?.n).toBe(nth(v.need, 1).n);
  });
});

describe('by kind', () => {
  it('most first, a tie in the order of ELEMENT_KINDS', () => {
    const of = (kind: ElementKind, n: number) => many(n, 'as_designed', { kind });
    const v = resultOf(live([...of('slab', 1), ...of('beam', 20), ...of('column', 23)]));
    expect(v.sameByKind.map((k) => [k.kind, k.items.length])).toEqual([['column', 23], ['beam', 20], ['slab', 1]]);
    const [first, second] = [nth(ELEMENT_KINDS, 0), nth(ELEMENT_KINDS, 1)];
    const tie = resultOf(live([...of(second, 2), ...of(first, 2)]));
    expect(tie.sameByKind.map((k) => k.kind)).toEqual([first, second]);
  });
});

describe('what a finding offers', () => {
  const statuses: FindingStatus[] = ['as_designed', 'missing', 'shifted', 'different', 'cannot_judge', 'not_assessed'];
  it('mode by status', () => {
    expect(statuses.map((s) => findingMode({ status: s }))).toEqual(['pass', 'decide', 'decide', 'decide', 'cannot', 'not_assessed']);
  });
  it('ask by status and severity', () => {
    for (const severity of ['high', 'medium', 'low'] as Severity[]) {
      expect(askKey({ status: 'cannot_judge', severity })).toBe('personAskCannot');
      expect(askKey({ status: 'missing', severity })).toBe(severity === 'high' ? 'personAsk' : 'personAskMedium');
      expect(askKey({ status: 'as_designed', severity })).toBeUndefined();
      expect(askKey({ status: 'not_assessed', severity })).toBeUndefined();
    }
  });
  it('reason', () => {
    const f = (status: FindingStatus, confidence: number, secondLook: SecondLook) => showsReason({ status, confidence, secondLook });
    expect(f('cannot_judge', 0.4, 'none')).toBe(true);
    expect(f('as_designed', 0.55, 'none')).toBe(true);
    expect(f('not_assessed', 0, 'none')).toBe(true);
    expect(f('missing', 0.7, 'raised')).toBe(true);
    expect(f('missing', 0.9, 'agreed')).toBe(false);
    expect(f('missing', 0.9, 'none')).toBe(false);
  });
});

describe('why not assessed', () => {
  const na = many(39, 'not_assessed');
  it('counts the failed first looks', () => {
    expect(notAssessedWhy({ findings: na, firstLooks: { calls: 5, failed: 3 } })).toEqual({ n: 39, failed: 3, calls: 5, reasons: [] });
  });
  it('leaves failed and calls out without them', () => {
    expect(notAssessedWhy({ findings: na })).toEqual({ n: 39, reasons: [] });
    expect(notAssessedWhy({ findings: na, firstLooks: { calls: 5, failed: 0 } })).toEqual({ n: 39, reasons: [] });
  });
  it('gives each message once', () => {
    expect(notAssessedWhy({ findings: na, modelFailures: [{ message: 'timed out' }, { message: 'timed out' }] })?.reasons).toEqual(['timed out']);
  });
  it('is undefined with none not assessed', () => {
    expect(notAssessedWhy({ findings: many(3, 'missing') })).toBeUndefined();
  });
});

describe('names', () => {
  const column = finding('missing', { label: 'Column B3 · second floor' });
  it('splits a label in both languages', () => {
    expect(findingNames(column, 'en')).toEqual({ what: 'Column B3', where: 'second floor' });
    expect(findingNames(column, 'hi')).toEqual({ what: 'कॉलम B3', where: 'दूसरी मंज़िल' });
  });
  it('names a sheet', () => {
    expect(sheetName(demoProject(), 'P1', 'en')).toBe('P1 front, left corner');
    expect(sheetName(demoProject(), 'P1', 'hi')).toBe('P1 सामने, बायाँ कोना');
    expect(sheetName(demoProject(), 'ZZ', 'en')).toBe('ZZ');
    expect(sheetName(undefined, 'P1', 'en')).toBe('P1');
  });
});

describe('paths', () => {
  it('builds the addresses', () => {
    expect(findingPath('/checks/abc', 19)).toBe('/checks/abc?n=19');
    expect(recordPath('/checks/abc', 19)).toBe('/checks/abc?n=19&view=record');
    expect(issuePath('/checks/k3f9a2c7', 19)).toBe('/checks/k3f9a2c7?n=19&issue=1');
    expect(reportPath('shanti-a')).toBe('/checks?report=shanti-a');
    expect(againPath({ source: 'virtual', projectId: 'shanti-a', anchorId: 'P1' })).toBe('/site');
    expect(againPath({ source: 'upload', projectId: 'shanti-a', anchorId: 'P1' })).toBe('/a/shanti-a/P1');
  });
});

describe('the addresses result builds are the ones sending reads', () => {
  it('the issue and the day report', () => {
    expect(issuePath(paths.check('k3f9a2c7'), 19)).toBe(sendingLinks.issue('k3f9a2c7', 19));
    expect(reportPath('shanti-a')).toBe(sendingLinks.report('shanti-a'));
  });
});
