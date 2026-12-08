// Pure code, safe in a browser: no `node:` import, no `process`. The scoreboard page imports this file.

/** The range printed beside a count (measurement.md, section 5). */
export type Range =
  | { kind: 'none' }
  | { kind: 'at_most'; percent: number }
  | { kind: 'between'; low: number; high: number };

/**
 * The 95% range for k of n. n = 0 has none. k = 0 gives the exact upper bound
 * (about 3 divided by n for a large n). Any other count gives the Wilson interval.
 */
export function countRange(k: number, n: number): Range {
  if (!Number.isInteger(k) || !Number.isInteger(n) || k < 0 || k > n) {
    throw new RangeError(`A count of ${k} of ${n} cannot be`);
  }
  if (n === 0) return { kind: 'none' };
  if (k === 0) return { kind: 'at_most', percent: Math.round((1 - 0.05 ** (1 / n)) * 100) };
  const z = 1.96;
  const p = k / n;
  const d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d;
  const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return { kind: 'between', low: Math.round((c - h) * 100), high: Math.round((c + h) * 100) };
}

/** The range on its own, in English. */
export function rangeText(range: Range): string {
  switch (range.kind) {
    case 'none':
      return 'no cases';
    case 'at_most':
      return `at most about ${range.percent}%`;
    case 'between':
      return `${range.low}% to ${range.high}%`;
  }
}

/** The count with its range in brackets. Never a percentage alone. */
export function countText(k: number, n: number): string {
  return `${k} of ${n} (${rangeText(countRange(k, n))})`;
}

/** The median; the mean of the two middle values for an even count. Does not change its argument. */
export function median(values: readonly number[]): number | undefined {
  if (values.length === 0) return undefined;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** The 95th percentile by nearest rank. Does not change its argument. */
export function percentile95(values: readonly number[]): number | undefined {
  if (values.length === 0) return undefined;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.ceil(0.95 * sorted.length) - 1];
}
