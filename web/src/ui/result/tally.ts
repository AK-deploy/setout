import type { Score } from '../../check/score';
import type { ScoreTally } from './text';

/**
 * The counts of a scorecard. Caught, missed and not judged add up to the planted defects this check judged; planted
 * defects in view that it did not cover are counted apart (`outside`) and never folded in.
 */
export function tally(score: Score): ScoreTally & { outside: number } {
  const caught = score.caught.length;
  const missed = score.missed.length;
  const nj = score.unsure.length;
  return { planted: caught + missed + nj, caught, missed, nj, fa: score.falseAlarms.length, outside: score.notMarked.length };
}
