import type { Finding } from '../../../../shared/findings';
import { askKey, findingMode, nextToDecide, type ResultView } from './model';

/** One thing the foot band can offer. `report` is for the page of a pass (result-15); nothing here produces it. */
export type Act =
  | { kind: 'confirm' | 'falseAlarm' | 'confirmOnSite' }
  | { kind: 'again' | 'issue' | 'back' | 'report' }
  | { kind: 'next'; n: number };

/** What the foot band of one finding holds: the sentence over the buttons, the two buttons, the lines under them. */
export interface FootPlan {
  ask?: 'personAsk' | 'personAskMedium' | 'personAskCannot';
  /** The outlined button, on the left. */
  other?: Act;
  /** The main button, on the right. No main means no foot band. */
  main?: Act;
  after: ('eitherUndone' | 'nothingSent')[];
}

/**
 * What the foot band offers for a finding, the same on the phone and on the wide screen. A decided finding offers the
 * way on (and the issue after a confirmation, when its page is ready); an undecided one offers the decision its outcome allows.
 */
export function footPlan(f: Finding, view: ResultView, can: { issue: boolean }): FootPlan {
  const verdict = f.decision?.verdict;
  if (verdict === 'confirmed') {
    const next = nextToDecide(view, f.n);
    if (can.issue) {
      return { main: { kind: 'issue' }, ...(next ? { other: { kind: 'next', n: next.n } satisfies Act } : {}), after: ['nothingSent'] };
    }
    return { main: next ? { kind: 'next', n: next.n } : { kind: 'back' }, after: [] };
  }
  if (verdict === 'dismissed') {
    const next = nextToDecide(view, f.n);
    return { main: next ? { kind: 'next', n: next.n } : { kind: 'back' }, after: [] };
  }
  switch (findingMode(f)) {
    case 'decide': {
      const ask = askKey(f);
      return { ...(ask ? { ask } : {}), other: { kind: 'falseAlarm' }, main: { kind: 'confirm' }, after: ['eitherUndone', 'nothingSent'] };
    }
    case 'cannot':
      return { ask: 'personAskCannot', other: { kind: 'again' }, main: { kind: 'confirmOnSite' }, after: [] };
    case 'not_assessed':
      return { main: { kind: 'again' }, after: [] };
    case 'pass':
      return { after: [] };
  }
}
