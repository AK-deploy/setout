import { describe, expect, it } from 'vitest';
import { DEFAULT_EXPECTED_MS, expectedMs, median } from './wait-time';

type Run = Parameters<typeof expectedMs>[0][number];

function run(hour: number, durationMs: number, mode: Run['mode'] = 'live'): Run {
  return { mode, durationMs, createdAt: `2026-12-09T${String(hour).padStart(2, '0')}:00:00.000Z` };
}

describe('median', () => {
  it('takes the middle one, or the mean of the two middle ones', () => {
    expect(median([5])).toBe(5);
    expect(median([1, 9])).toBe(5);
    expect(median([9, 1, 5])).toBe(5);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });

  it('does not reorder its argument', () => {
    const values = [9, 1, 5];
    median(values);
    expect(values).toEqual([9, 1, 5]);
  });

  it('throws RangeError on an empty list', () => {
    expect(() => median([])).toThrow(RangeError);
  });
});

describe('expectedMs', () => {
  it('is 30000 when there is no run', () => {
    expect(expectedMs([])).toBe(30000);
  });

  it('is the length of a single live run', () => {
    expect(expectedMs([run(10, 96000)])).toBe(96000);
  });

  it('takes the median of the three most recent, in whatever order the list is given', () => {
    const runs = [run(10, 20000), run(11, 96000), run(12, 40000), run(13, 26000)];
    expect(expectedMs(runs)).toBe(40000);
    expect(expectedMs([...runs].reverse())).toBe(40000);
    expect(expectedMs([run(12, 40000), run(10, 20000), run(13, 26000), run(11, 96000)])).toBe(40000);
  });

  it('does not count a check made with no model', () => {
    const runs = [run(10, 20000), run(11, 96000), run(12, 40000), run(13, 1000, 'standin')];
    expect(expectedMs(runs)).toBe(40000);
  });

  it('does not count a run of no length', () => {
    expect(expectedMs([run(10, 0)])).toBe(DEFAULT_EXPECTED_MS);
    expect(expectedMs([run(10, 50000), run(11, 0)])).toBe(50000);
  });

  it('rounds to a whole millisecond', () => {
    expect(expectedMs([run(10, 30000), run(11, 41001)])).toBe(35501);
  });
});

describe('DEFAULT_EXPECTED_MS', () => {
  it('is 30000', () => {
    expect(DEFAULT_EXPECTED_MS).toBe(30000);
  });
});
