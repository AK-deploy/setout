import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Finding } from '../../../../shared/findings';
import { findingKeys } from './foot';
import { resultOf } from './model';
import { decision, finding, five, run } from './testing';

const keys = (f: Finding, others: Finding[] = []) => findingKeys(f, resultOf(run([f, ...others])));

describe('an undecided deviation', () => {
  it('False alarm on paper, Confirm inked, for missing, shifted and different alike, whatever the severity', () => {
    for (const status of ['missing', 'shifted', 'different'] as const) {
      for (const severity of ['high', 'medium', 'low'] as const) {
        expect(keys(finding(19, status, { severity }))).toEqual({ other: { kind: 'falseAlarm' }, main: { kind: 'confirm' } });
      }
    }
  });
});

describe('cannot judge', () => {
  it('offers Check again and Confirm on site', () => {
    expect(keys(finding(56, 'cannot_judge', { severity: 'high' }))).toEqual({ other: { kind: 'again' }, main: { kind: 'confirmOnSite' } });
  });
});

describe('decided', () => {
  it('a confirmed finding with others undecided offers Undo and the next one after it', () => {
    const f = finding(19, 'missing', { decision: decision('confirmed') });
    const others = [finding(2, 'shifted'), finding(51, 'missing'), finding(68, 'different', { severity: 'medium' })];
    const view = resultOf(run([f, ...others]));
    const n = view.undecided.find((g) => view.need.findIndex((h) => h.n === g.n) > view.need.findIndex((h) => h.n === 19))?.n;
    expect(n).toBeDefined();
    expect(findingKeys(f, view)).toEqual({ other: { kind: 'undo' }, main: { kind: 'next', n } });
  });

  it('a dismissed one gives the same', () => {
    const f = finding(19, 'missing', { decision: decision('dismissed') });
    const others = [finding(51, 'missing'), finding(68, 'different', { severity: 'medium' })];
    const view = resultOf(run([f, ...others]));
    const got = findingKeys(f, view);
    expect(got.other).toEqual({ kind: 'undo' });
    expect(got.main).toMatchObject({ kind: 'next' });
    expect(got.main).toEqual({ kind: 'next', n: view.undecided.find((g) => view.need.findIndex((h) => h.n === g.n) > view.need.findIndex((h) => h.n === 19))?.n });
  });

  it('with none after it, the next is the first undecided one', () => {
    const open = finding(2, 'shifted');
    const f = finding(68, 'different', { severity: 'medium', decision: decision('confirmed') });
    const view = resultOf(run([open, f]));
    const at = view.need.findIndex((g) => g.n === 68);
    expect(view.need.findIndex((g) => g.n === 2)).toBeLessThan(at);
    expect(findingKeys(f, view)).toEqual({ other: { kind: 'undo' }, main: { kind: 'next', n: 2 } });
  });

  it('when it was the last undecided, Undo alone', () => {
    const all = five().map((f) => (f.status === 'as_designed' ? f : { ...f, decision: decision('confirmed') }));
    const f = all.find((g) => g.n === 19) as Finding;
    expect(findingKeys(f, resultOf(run(all)))).toEqual({ main: { kind: 'undo' } });
  });
});

describe('the rest', () => {
  it('not assessed offers Check again alone', () => {
    expect(keys(finding(7, 'not_assessed'))).toEqual({ main: { kind: 'again' } });
  });

  it('a pass offers nothing', () => {
    expect(keys(finding(200, 'as_designed'))).toEqual({});
  });

  it('a pass that carries a decision still offers Undo', () => {
    expect(keys(finding(200, 'as_designed', { decision: decision('dismissed') }))).toEqual({ main: { kind: 'undo' } });
  });
});

describe('no sentence', () => {
  it('the source holds no ask, no after, no issue and no personAsk', () => {
    const source = readFileSync(new URL('./foot.ts', import.meta.url), 'utf8');
    for (const word of ['ask', 'after', 'issue', 'personAsk']) expect(source).not.toContain(word);
  });
});
