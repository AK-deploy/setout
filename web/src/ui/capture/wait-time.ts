import type { CheckRun } from '../../../../shared/api';

/** What a wait is drawn against when this phone has made no check yet: the design's own figure (SPEC, S2). */
export const DEFAULT_EXPECTED_MS = 30_000;

/** The middle of a list of numbers; the mean of the two middle ones when the count is even. The list must not be empty. */
export function median(values: readonly number[]): number {
  if (values.length === 0) throw new RangeError('median of an empty list');
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  const upper = sorted[mid] as number;
  return sorted.length % 2 === 1 ? upper : ((sorted[mid - 1] as number) + upper) / 2;
}

/**
 * The expected length of the next check in ms: the median of the lengths of this phone's three most recent checks made by a
 * model (mode 'live'), most recent by createdAt; DEFAULT_EXPECTED_MS when there is none. Checks made with no model ran no model
 * and are not counted.
 */
export function expectedMs(runs: readonly Pick<CheckRun, 'mode' | 'durationMs' | 'createdAt'>[]): number {
  const recent = runs
    .filter((run) => run.mode === 'live' && Number.isFinite(run.durationMs) && run.durationMs > 0)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0))
    .slice(0, 3);
  if (recent.length === 0) return DEFAULT_EXPECTED_MS;
  return Math.round(median(recent.map((run) => run.durationMs)));
}
