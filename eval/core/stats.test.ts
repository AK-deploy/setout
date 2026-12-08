// Pure code, safe in a browser: no `node:` import, no `process`.
import { describe, expect, it } from 'vitest';
import { countRange, countText, median, percentile95, rangeText } from './stats.js';

describe('stats', () => {
  it('prints the Round 1 figure as the plan does', () => {
    expect(countText(3, 8)).toBe('3 of 8 (14% to 69%)');
  });

  it('prints a zero with its upper bound', () => {
    expect(countText(0, 30)).toBe('0 of 30 (at most about 10%)');
    expect(countRange(0, 3)).toEqual({ kind: 'at_most', percent: 63 });
  });

  it('prints no cases as no cases', () => {
    expect(countText(0, 0)).toBe('0 of 0 (no cases)');
  });

  it('keeps a full count inside 100', () => {
    expect(countRange(8, 8)).toEqual({ kind: 'between', low: 68, high: 100 });
  });

  it('refuses a count that cannot be', () => {
    expect(() => countRange(9, 8)).toThrow(RangeError);
    expect(() => countRange(-1, 8)).toThrow(RangeError);
    expect(() => countRange(1.5, 8)).toThrow(RangeError);
  });

  it('takes the median and the 95th percentile by nearest rank', () => {
    expect(median([3, 1])).toBe(2);
    expect(median([5, 1, 3])).toBe(3);
    expect(median([])).toBeUndefined();
    const to = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
    expect(percentile95(to(20))).toBe(19);
    expect(percentile95(to(30))).toBe(29);
    expect(percentile95([7])).toBe(7);
  });

  it('gives the range on its own', () => {
    expect(rangeText(countRange(3, 8))).toBe('14% to 69%');
    expect(rangeText(countRange(0, 4))).toBe('at most about 53%');
    expect(rangeText(countRange(0, 0))).toBe('no cases');
  });
});
