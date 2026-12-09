import { dayMonth } from '../../../../shared/records';
import { fill, type Pair } from '../../../../shared/words';
import { openProposals } from '../../../../shared/unit/proposals';
import type { Proposal, UnitCheck } from '../../../../shared/unit/types';
import { UNIT_WORDS, sideAnswer, unitSentences, type Said } from '../../../../shared/unit/words';
import { paths } from '../../lib/router';
import { rupees, seconds } from '../kit/format';

/**
 * Which screen a stored unit check is. Pure: the record decides, nothing else. While the plate is being read there is
 * no outcome yet, so the screen is 'reading' and never a provisional answer.
 */
export type Screen = 'reading' | 'right' | 'elsewhere' | 'noOrder' | 'cannotRead' | 'cannotPlace' | 'notAssessed' | 'pad' | 'side';

export function screenOf(check: Pick<UnitCheck, 'plate' | 'outcome' | 'place'>): Screen {
  switch (check.plate.status) {
    case 'reading':
      return 'reading';
    case 'not_asked':
      return 'pad';
    case 'not_assessed':
      // A place that cannot be stated is said first, whether or not a model answered about the plate.
      return check.place.status === 'cannot_place' ? 'cannotPlace' : 'notAssessed';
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

/**
 * Whether a check holds anything of a plate to show: the crop that was cut, or a box the model gave for the plate or for
 * one of its lines. A check in which no plate was found holds none of them: its picture is then the photograph with the
 * aim mark, never the photograph named "Plate".
 */
export function showsPlate(check: Pick<UnitCheck, 'images' | 'plate'>): boolean {
  const { plate } = check;
  return check.images.plate !== undefined || plate.box !== undefined || plate.model?.box !== undefined || plate.serial?.box !== undefined;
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

/**
 * Whether the page may offer the text of the check to send. `about` 'check' is the text of the check itself: offered
 * for the answer on no order, and for a unit that was named (right unit right place, right model planned elsewhere)
 * only after a person confirmed the proposal the two buttons decide. `about` 'proposal' is the text of the 'drop-off
 * not free' proposal: offered only after a person approved it, and not for one that was withdrawn, dismissed or only
 * points at an earlier check's. A plate that cannot be read, a place that cannot be stated, a plate nobody assessed,
 * a side answer and a plate still being read have no text.
 */
export function canSend(check: UnitCheck, about: 'check' | 'proposal'): boolean {
  if (about === 'proposal') {
    const proposal = dropOff(check);
    return proposal !== undefined && proposal.withdrawn === undefined && proposal.sameAs === undefined && proposal.decision?.verdict === 'confirmed';
  }
  switch (check.outcome) {
    case 'on_no_order':
      return check.plate.status === 'read';
    case 'right_unit_right_place':
    case 'right_model_planned_elsewhere':
      return answerProposal(check)?.decision?.verdict === 'confirmed';
    case 'cannot_read_plate':
    case 'cannot_place':
    case 'model_only':
    case 'no_planned_pad':
    case null:
      return false;
  }
}

/** One nearest order line as the table shows it: the line's id, its text in the field that differs, the 1-based character where it differs, and the sentence under the row. */
export interface NearestRow {
  id: string;
  field: 'model' | 'serial';
  text: string;
  diffAt: number;
  why: Pair;
}

/** The rows of the nearest lines, in the order the check holds them, each with the sentence `unitSentences` writes for it. */
export function nearestRows(check: UnitCheck): NearestRow[] {
  const said = unitSentences(check).nearest;
  return check.nearest.map((near, i) => {
    const sentence = said[i];
    if (sentence === undefined || sentence.id !== near.id) throw new Error(`The unit check holds no sentence for its nearest line ${near.id}, so its row cannot be drawn.`);
    return { id: near.id, field: near.field, text: near.recordText, diffAt: near.differsAt, why: sentence.row };
  });
}

/** Where Retake goes: the units page of the sheet the caller named, else of the sheet the place names; undefined when neither is known. */
export function retakePath(check: Pick<UnitCheck, 'projectId' | 'anchorId' | 'place'>): string | undefined {
  const sheet = check.anchorId ?? check.place.sheet;
  return sheet === undefined ? undefined : paths.units(check.projectId, sheet);
}

/**
 * The plate half under a place that cannot be stated: what the plate said, as far as it was answered. A unit that was
 * identified gets the sentence of its order line and its planned pad; a plate that could not be read gets its own
 * outcome and reason; a device on no order gets the sentence that no line has it; a side answer gets its English
 * sentence; a plate the model did not answer gets 'Not assessed' and its reason. Undefined when no plate part was
 * asked or it is still being read, and when the place was stated (the plate then has its own screen).
 */
export function plateHalf(check: UnitCheck): Said | undefined {
  const s = unitSentences(check);
  switch (check.outcome) {
    case 'cannot_place':
      return s.plateLine;
    case 'cannot_read_plate': {
      if (s.outcome === undefined || s.reason === undefined) throw new Error('The unit check says the plate cannot be read but holds no outcome and reason, so its plate half cannot be written.');
      return { en: `${s.outcome.en}. ${s.reason.en}`, hi: `${s.outcome.hi}। ${s.reason.hi}` };
    }
    case 'on_no_order':
      return UNIT_WORDS.noLine;
    case 'model_only':
    case 'no_planned_pad':
      return sideAnswer(check);
    case 'right_unit_right_place':
    case 'right_model_planned_elsewhere':
      return undefined;
    case null: {
      const said = s.notAssessed;
      if (said === undefined) return undefined;
      if (said.why === undefined) return said.lead;
      if (said.why.englishOnly === true) {
        const en = `${said.lead.en}. ${said.why.en}`;
        return { en, hi: en, englishOnly: true };
      }
      return { en: `${said.lead.en}. ${said.why.en}`, hi: `${said.lead.hi}। ${said.why.hi}` };
    }
  }
}

/** One row of the wide table of a drop-off proposal: the name of the row, then its cells, each in both languages. */
export interface DropOffRow {
  head: Pair;
  cells: Pair[];
}

/**
 * What the drop-off page shows for a check. `holder` is the id of the check that holds the proposal: the check
 * itself, or, when its proposal only points at an earlier one (`sameAs`), that earlier check. Until the earlier
 * check is passed as `first` nothing else is known, so only `holder` is returned. Once it is, `state` says which
 * of the four screens it is, and `rows` are the two rows of the wide table.
 *
 * - 'waiting': open, nobody has decided it; Approve and Dismiss show.
 * - 'decided': a person confirmed or dismissed it; the decision with Undo shows.
 * - 'withdrawn': the unit was seen elsewhere (or another unit on the pad); `raisedAt` is when the proposal was
 *   raised, `withdrawnAt` the time of the photo that withdrew it, `by` the id of that check. `later`, when passed,
 *   says whether that photo shows the standing unit on a pad as planned (`standsAt` is that pad).
 * - 'repeat': the page was asked for a check whose proposal points at the first; the first's proposal shows and
 *   neither button does.
 */
export type DropOffView =
  | { holder: string; state: 'unloaded' }
  | {
      holder: string;
      state: 'waiting' | 'decided' | 'withdrawn' | 'repeat';
      proposal: Proposal;
      raisedAt: string;
      withdrawnAt?: string;
      by?: string;
      standsAt?: string;
      rows: [DropOffRow, DropOffRow];
    };

const both = (pair: Pair, vars: Record<string, string>, varsHi: Record<string, string> = vars): Pair => ({ en: fill(pair.en, vars), hi: fill(pair.hi, varsHi) });

function dropOffRows(holder: Pick<UnitCheck, 'unit'>, proposal: Proposal): [DropOffRow, DropOffRow] {
  const need = <T,>(value: T | undefined, what: string): T => {
    if (value === undefined) throw new Error(`The drop-off proposal for delivery ${proposal.delivery} does not hold ${what}, so its table cannot be drawn.`);
    return value;
  };
  const pad = need(proposal.pad, 'its pad');
  const unit = need(proposal.standingUnit, 'the unit that stands on the pad');
  const day = need(proposal.bookedDate, 'the booked day');
  const delivery: Pair =
    proposal.bookedUnit !== undefined
      ? both(UNIT_WORDS.deliveryRow, { d: proposal.delivery, v: proposal.bookedUnit })
      : { en: `${UNIT_WORDS.delivery.en} ${proposal.delivery}`, hi: `${UNIT_WORDS.delivery.hi} ${proposal.delivery}` };
  const booked = both(UNIT_WORDS.padBooked, { p: pad, date: dayMonth(day, 'en') }, { p: pad, date: dayMonth(day, 'hi') });
  // The planned pad of the standing unit is the unit's own record; a unit with none planned has no such cell.
  const planned = holder.unit?.plannedPad;
  const row2: Pair[] = [...(planned !== undefined ? [both(UNIT_WORDS.plannedPad, { p: planned })] : []), both(UNIT_WORDS.nowOnPad, { p: pad })];
  return [
    { head: delivery, cells: [booked] },
    { head: both(UNIT_WORDS.unitRow, { u: unit }), cells: row2 },
  ];
}

/**
 * The drop-off page of a check, pure. Undefined when the check holds no drop-off proposal (the page is then 'not
 * found'). `first` is the check a pointer names; `later` is the check that withdrew the proposal.
 */
export function dropOffView(check: UnitCheck, first?: UnitCheck, later?: UnitCheck): DropOffView | undefined {
  const own = dropOff(check);
  if (own === undefined) return undefined;
  const repeat = own.sameAs !== undefined;
  if (repeat && first === undefined) return { holder: own.sameAs as string, state: 'unloaded' };
  const holder = repeat ? (first as UnitCheck) : check;
  if (repeat && holder.id !== own.sameAs) throw new Error(`The drop-off proposal points at check ${own.sameAs}, not at ${holder.id}.`);
  const proposal = dropOff(holder);
  if (proposal === undefined) throw new Error(`Check ${holder.id} holds no drop-off proposal, though check ${check.id} points at it.`);
  if (proposal.sameAs !== undefined) throw new Error(`Check ${holder.id} points at another check's drop-off proposal, so it is not the first.`);
  const view = { holder: holder.id, proposal, raisedAt: holder.createdAt, rows: dropOffRows(holder, proposal) };
  if (proposal.withdrawn) {
    if (later !== undefined && later.id !== proposal.withdrawn.by) throw new Error(`The proposal was withdrawn by check ${proposal.withdrawn.by}, not by ${later.id}.`);
    const standing = later?.outcome === 'right_unit_right_place' && later.unit?.tag === proposal.standingUnit && later.place.status === 'placed' ? later.place.pad?.id : undefined;
    return { ...view, state: 'withdrawn', withdrawnAt: proposal.withdrawn.at, by: proposal.withdrawn.by, ...(standing !== undefined ? { standsAt: standing } : {}) };
  }
  if (repeat) return { ...view, state: 'repeat' };
  return { ...view, state: proposal.decision ? 'decided' : 'waiting' };
}

/**
 * The quiet line of the room view: only what was measured for this check. Nothing when no model was called (a pad with
 * no plate part, no model connected, the budget reached): the line is then not drawn, and no "0 s" is printed. Else the
 * model; the seconds the check took; the rupees, when the record holds a cost.
 */
export function quietItems(check: Pick<UnitCheck, 'plate' | 'model' | 'durationMs' | 'costInr'>): string[] {
  const { status, reason } = check.plate;
  if (status === 'not_asked' || (status === 'not_assessed' && (reason === 'no_model' || reason === 'budget_reached'))) return [];
  const asked = status === 'read' || status === 'cannot_read' || status === 'not_assessed';
  return [...(asked && check.model !== '' ? [check.model] : []), seconds(check.durationMs), ...(check.costInr !== undefined ? [rupees(check.costInr)] : [])];
}
