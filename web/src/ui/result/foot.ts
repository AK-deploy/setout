import type { Finding } from '../../../../shared/findings';
import { findingMode, nextToDecide, type ResultView } from './model';

/** One key of a finding's title block. */
export type FindingKey = { kind: 'confirm' | 'falseAlarm' | 'confirmOnSite' | 'again' | 'undo' } | { kind: 'next'; n: number };

/** The keys of a finding's title block: `main` is inked and on the right; `other` is on paper, on its left. Neither: the title block has no action row. */
export interface FindingKeys {
  other?: FindingKey;
  main?: FindingKey;
}

/** What the title block of a finding offers. A decided finding offers Undo and the next one still to decide (Undo alone when none is left); an undecided one offers the decision its answer allows; a pass offers nothing. */
export function findingKeys(f: Finding, view: ResultView): FindingKeys {
  if (f.decision) {
    const next = nextToDecide(view, f.n);
    return next ? { other: { kind: 'undo' }, main: { kind: 'next', n: next.n } } : { main: { kind: 'undo' } };
  }
  switch (findingMode(f)) {
    case 'decide':
      return { other: { kind: 'falseAlarm' }, main: { kind: 'confirm' } };
    case 'cannot':
      return { other: { kind: 'again' }, main: { kind: 'confirmOnSite' } };
    case 'not_assessed':
      return { main: { kind: 'again' } };
    case 'pass':
      return {};
  }
}
