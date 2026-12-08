import type { Pair } from '../../../../shared/words';
import { openProposals } from '../../../../shared/unit/proposals';
import type { Proposal, UnitCheck } from '../../../../shared/unit/types';

/**
 * Which screen a stored unit check is. Pure: the record decides, nothing else. While the plate is being read there is
 * no outcome yet, so the screen is 'reading' and never a provisional answer.
 */
export type Screen = 'reading' | 'right' | 'elsewhere' | 'noOrder' | 'cannotRead' | 'cannotPlace' | 'notAssessed' | 'pad' | 'side';

export function screenOf(check: Pick<UnitCheck, 'plate' | 'outcome'>): Screen {
  switch (check.plate.status) {
    case 'reading':
      return 'reading';
    case 'not_asked':
      return 'pad';
    case 'not_assessed':
      return 'notAssessed';
    case 'read':
    case 'cannot_read':
      break;
  }
  switch (check.outcome) {
    case 'right_unit_right_place':
      return 'right';
    case 'right_model_planned_elsewhere':
      return 'elsewhere';
    case 'on_no_order':
      return 'noOrder';
    case 'cannot_read_plate':
      return 'cannotRead';
    case 'cannot_place':
      return 'cannotPlace';
    case 'model_only':
    case 'no_planned_pad':
      return 'side';
    case null:
      throw new Error(`The unit check has a plate that was ${check.plate.status === 'read' ? 'read' : 'not readable'} but holds no answer, so no screen can be chosen.`);
  }
}

/** True for a proposal a person can still decide: not withdrawn, and not a pointer at an earlier check's. */
export function isOpen(proposal: Proposal): boolean {
  return openProposals({ proposals: [proposal] }).length === 1;
}

/** The proposal the two buttons of the page decide: the first open one that is not 'drop-off not free'. */
export function answerProposal(check: Pick<UnitCheck, 'proposals'>): Proposal | undefined {
  return openProposals(check).find((p) => p.kind !== 'drop_off_not_free');
}

/** The 'drop-off not free' proposal, if the check holds one. It is decided on its own page, not by the two buttons. */
export function dropOff(check: Pick<UnitCheck, 'proposals'>): Proposal | undefined {
  return check.proposals.find((p) => p.kind === 'drop_off_not_free');
}

/** The word of the button that was pressed: the main one for 'confirmed', the other for 'dismissed'. Nothing for an undecided proposal. */
export function decidedWord(proposal: Pick<Proposal, 'decision'>, words: { main: Pair; other: Pair }): Pair | undefined {
  switch (proposal.decision?.verdict) {
    case 'confirmed':
      return words.main;
    case 'dismissed':
      return words.other;
    case undefined:
      return undefined;
  }
}
