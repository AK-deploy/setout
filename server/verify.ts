import type { Box, SecondLook } from '../shared/findings.js';
import { CONFIDENCE, isDeviation } from '../shared/findings.js';
import type { Judgement, MarkedElement } from '../shared/repair.js';
import { PRIORITY } from '../shared/severity.js';

/**
 * Two looks. Every element is judged on a close-up of its own patch of the view. Anything that
 * look flags, or cannot judge, is then judged again on a wider view of the same place, and the
 * two answers are combined by fixed rules. A false alarm costs the engineer's trust, so a flag
 * is shown only when both looks stand behind it.
 */

export const VERIFY = {
  /** Most flagged or unjudged elements to look at again. */
  maxSecondLooks: 16,
  /** The second look must be this sure the element fits before it settles a "can't judge" as a pass. */
  clearAt: CONFIDENCE.high,
  /** The second look must be this sure before it settles a "can't judge" as a flag. */
  raiseAt: 0.8,
  /** A flag that rests on the second look alone is shown no higher than this. */
  raisedCap: 0.7,
} as const;

/** How much of the frame each look shows round an element. */
export const VIEWS = {
  /** First look: close, for detail. */
  close: { scale: 2.4, min: 0.22 },
  /** Second look: a step back, for context, without losing the element. */
  wide: { scale: 3.2, min: 0.32 },
} as const;

export type View = keyof typeof VIEWS;

/** Which elements get a second look: every flag and every "can't judge", safety and structure first. */
export function planSecondLooks(marked: MarkedElement[], first: ReadonlyMap<number, Judgement>): MarkedElement[] {
  return marked
    .filter((m) => {
      const j = first.get(m.mark.n);
      return j !== undefined && (isDeviation(j.status) || j.status === 'cannot_judge');
    })
    .sort((a, b) => PRIORITY[a.element.kind] - PRIORITY[b.element.kind] || a.mark.n - b.mark.n)
    .slice(0, VERIFY.maxSecondLooks);
}

/** The part of the frame a look shows, as fractions: left, top, right, bottom. */
export function cropRegion(box: Box, view: View = 'close'): Box {
  const { scale, min } = VIEWS[view];
  const [l, t, r, b] = box;
  const w = Math.min(1, Math.max(min, (r - l) * scale));
  const h = Math.min(1, Math.max(min, (b - t) * scale));
  const cx = (l + r) / 2;
  const cy = (t + b) / 2;
  const left = Math.min(1 - w, Math.max(0, cx - w / 2));
  const top = Math.min(1 - h, Math.max(0, cy - h / 2));
  return [left, top, left + w, top + h];
}

export type SecondResult = Judgement | 'failed';

export interface Merged {
  judgement: Judgement;
  secondLook: SecondLook;
}

/**
 * Combine the first look with the second.
 * - A flag stands only when the second look also sees a deviation.
 * - A flag is never cleared quietly. When the second look disagrees, or fails, the element is
 *   shown as "can't judge" and handed to a person: one look saw a defect, and a wrong pass on
 *   a real defect is the costliest mistake this tool can make.
 * - A "can't judge" is settled only by a decisive second look.
 */
export function mergeLooks(first: Judgement, second: SecondResult): Merged {
  const firstFlag = isDeviation(first.status);
  if (second === 'failed') {
    if (firstFlag) {
      return {
        judgement: { ...first, status: 'cannot_judge', confidence: Math.min(first.confidence, 0.55), note: `${first.note} The second look did not finish.`.trim() },
        secondLook: 'unfinished',
      };
    }
    return { judgement: first, secondLook: 'none' };
  }
  const secondFlag = isDeviation(second.status);

  if (firstFlag) {
    if (secondFlag) {
      // The close-up sees more detail, so its status and note stand; the two confidences are averaged.
      return { judgement: { ...first, confidence: (first.confidence + second.confidence) / 2, note: first.note || second.note }, secondLook: 'agreed' };
    }
    const disagreed = second.status === 'as_designed';
    const said = disagreed ? 'The second look saw nothing wrong; the two looks disagree.' : 'The second look could not tell.';
    return { judgement: { ...first, status: 'cannot_judge', confidence: Math.min(first.confidence, 0.55), note: `${first.note} ${said}`.trim() }, secondLook: disagreed ? 'disagreed' : 'unsure' };
  }

  if (first.status === 'cannot_judge') {
    if (secondFlag && second.confidence >= VERIFY.raiseAt) {
      return { judgement: { ...second, confidence: Math.min(second.confidence, VERIFY.raisedCap) }, secondLook: 'raised' };
    }
    if (second.status === 'as_designed' && second.confidence >= VERIFY.clearAt) {
      return { judgement: second, secondLook: 'cleared' };
    }
    return { judgement: first, secondLook: 'unsure' };
  }

  return { judgement: first, secondLook: 'none' };
}
