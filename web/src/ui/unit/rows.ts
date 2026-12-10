import type { PadRef } from '../../../../shared/place/place';
import { dayMonth, isApproved, recordWords, type Delivery, type P6Activity, type Submittal } from '../../../../shared/records';
import type { Pair } from '../../../../shared/words';
import type { Proposal, UnitCheck, UnitRef } from '../../../../shared/unit/types';
import { UNIT_WORDS, unitSentences } from '../../../../shared/unit/words';
import { paths, withQuery } from '../../lib/router';
import type { Two } from '../setup/two';
import { isOpen, screenOf } from './state';

export type RowIcon = 'unit' | 'pad' | 'here' | 'planned' | 'order' | 'need' | 'doc' | 'plate';

/**
 * One ruled row of what is planned: a pictogram, a tag, words, a lettered figure and a mark at the end.
 * The pictogram carries the label; the word of `name` is only what a screen reader hears.
 */
export interface UnitRow {
  key: string;
  icon: RowIcon;
  /** the word a screen reader gets for the pictogram */
  name: Two;
  /** a mark lettered in a tag */
  tag?: string;
  /** words after the tag */
  words?: Two;
  /** a lettered figure after them: a date, a serial, a pad */
  fig?: Two;
  end?: 'tick' | 'cross';
  /** the red arrow of the drawing before the tag: it goes there */
  arrow?: boolean;
  /** the words name a fault: red pen, underlined */
  pen?: boolean;
  /** the row leads somewhere */
  to?: string;
  /** the product's sentence the row stands for, heard by a screen reader */
  said?: Pair;
}

const NAME = {
  unit: ['Unit', 'यूनिट'],
  pad: ['Pad', 'पैड'],
  here: ['Here', 'यहाँ'],
  planned: ['Planned', 'तय जगह'],
  plannedHere: ['Planned', 'यहाँ तय'],
  need: ['Needed', 'ज़रूरत'],
  delivery: ['Delivery', 'डिलीवरी'],
  submittal: ['Submittal', 'सबमिटल'],
  proposed: ['Proposed', 'प्रस्ताव'],
  serial: ['Serial', 'सीरियल'],
} as const satisfies Record<string, Two>;

const WRONG_PLACE: Two = ['Wrong location', 'ग़लत जगह'];
const levelWords = (n: number): Two => [`Level ${n}`, `लेवल ${n}`];
const day = (iso: string): Two => [dayMonth(iso, 'en'), dayMonth(iso, 'hi')];
const pairOf = (p: Pair): Two => [p.en, p.hi];

type End = 'tick' | 'cross';

function unitRow(unit: UnitRef, end?: End): UnitRow {
  return {
    key: 'unit',
    icon: 'unit',
    name: NAME.unit,
    tag: unit.tag,
    ...(unit.what ? { words: [unit.what, unit.whatHi ?? unit.what] as const } : {}),
    ...(end ? { end } : {}),
  };
}

function padRow(pad: PadRef, icon: 'pad' | 'here', end?: End): UnitRow {
  return {
    key: icon,
    icon,
    name: icon === 'pad' ? NAME.pad : NAME.here,
    tag: pad.id,
    words: levelWords(pad.level),
    ...(end ? { end } : {}),
  };
}

/** The pad the unit is planned for; nothing when the record does not say. */
function goesRow(unit: UnitRef): UnitRow[] {
  if (unit.plannedPad === undefined || unit.plannedLevel === undefined) return [];
  return [{ key: 'planned', icon: 'planned', name: NAME.planned, arrow: true, tag: unit.plannedPad, words: levelWords(unit.plannedLevel) }];
}

function deliveryRow(d: Pick<Delivery, 'id' | 'date'>, end?: End): UnitRow {
  return { key: 'delivery', icon: 'order', name: NAME.delivery, tag: d.id, fig: day(d.date), ...(end ? { end } : {}) };
}

function submittalRow(s: Submittal, approved: boolean | undefined): UnitRow {
  const words = recordWords.submittal(s);
  // A tick is only for a check that compared the unit with the record; a pad that was only aimed at carries none.
  const end: End | undefined = approved === false ? 'cross' : approved === true && isApproved(s) ? 'tick' : undefined;
  return {
    key: 'submittal',
    icon: 'doc',
    name: NAME.submittal,
    ...(s.revision ? { tag: s.revision } : { words: [words.en, words.hi] as const }),
    ...(end ? { end } : {}),
  };
}

/** The activity's name is the buyer's own and is shown as written. */
function needRow(a: Pick<P6Activity, 'name' | 'date'>): UnitRow {
  return { key: 'need', icon: 'need', name: NAME.need, words: [a.name, a.name], fig: day(a.date) };
}

/** What the plan holds at the pad that was aimed at: the unit planned there and its delivery. */
function plannedHere(check: UnitCheck): UnitRow[] {
  const planned = check.planned;
  if (!planned) return [];
  const rows: UnitRow[] = [];
  const unit = planned.unit;
  if (unit) {
    rows.push({
      key: 'plannedHere',
      icon: 'planned',
      name: NAME.plannedHere,
      tag: unit.tag,
      ...(unit.what ? { words: [unit.what, unit.whatHi ?? unit.what] as const } : {}),
    });
  }
  const delivery = planned.records?.delivery;
  if (delivery) rows.push(deliveryRow(delivery));
  return rows;
}

function proposalLine(check: UnitCheck, kind: Proposal['kind']): Pair | undefined {
  return unitSentences(check).proposals.find((p) => p.kind === kind)?.lines[0];
}

/** The proposals a row shows: a delivery issue, and a drop-off that is not free while a person can still decide it. */
function proposalRows(check: UnitCheck): UnitRow[] {
  const rows: UnitRow[] = [];
  const issue = check.proposals.find((p) => p.kind === 'delivery_issue' && !p.withdrawn);
  if (issue) {
    const said = proposalLine(check, 'delivery_issue');
    rows.push({
      key: 'proposed',
      icon: 'order',
      name: NAME.proposed,
      tag: issue.delivery,
      words: WRONG_PLACE,
      pen: true,
      ...(said ? { said } : {}),
    });
  }
  const drop = check.proposals.find((p) => p.kind === 'drop_off_not_free' && isOpen(p));
  if (drop) {
    rows.push({
      key: 'dropoff',
      icon: 'order',
      name: NAME.proposed,
      tag: drop.delivery,
      words: pairOf(UNIT_WORDS.dropoffHead),
      pen: true,
      to: withQuery(paths.unit(check.id), { show: 'dropoff' }),
    });
  }
  return rows;
}

/** The rows of what is planned, read from one stored check. A row whose data is missing is left out; nothing stands in. */
export function rowsOf(check: UnitCheck): UnitRow[] {
  const s = unitSentences(check);
  const pad = check.place.status === 'placed' ? check.place.pad : undefined;
  const recs = check.unitRecords;
  const unit = check.unit;
  const rows: UnitRow[] = [];
  switch (screenOf(check)) {
    case 'right': {
      if (unit) rows.push(unitRow(unit, 'tick'));
      if (pad) rows.push({ ...padRow(pad, 'pad', 'tick'), ...(s.sentence ? { said: s.sentence } : {}) });
      const delivery = recs?.delivery;
      if (delivery) {
        const confirmed = check.proposals.find((p) => p.kind === 'drop_off_confirmed' && p.delivery === delivery.id && !p.withdrawn);
        const said = confirmed ? proposalLine(check, 'drop_off_confirmed') : undefined;
        rows.push({ ...deliveryRow(delivery, confirmed ? 'tick' : undefined), ...(said ? { said } : {}) });
      }
      if (recs?.submittal) rows.push(submittalRow(recs.submittal, check.submittalApproved));
      rows.push(...proposalRows(check));
      break;
    }
    case 'elsewhere': {
      if (unit) rows.push(unitRow(unit, 'tick'));
      if (pad) rows.push({ ...padRow(pad, 'here', 'cross'), ...(s.sentence ? { said: s.sentence } : {}) });
      if (unit) rows.push(...goesRow(unit));
      if (recs?.activity) rows.push({ ...needRow(recs.activity), ...(s.needed ? { said: s.needed } : {}) });
      rows.push(...proposalRows(check));
      break;
    }
    case 'noOrder': {
      const serial = check.plate.serial?.text;
      if (check.nearest[0]?.field !== 'serial' && serial) {
        rows.push({ key: 'serial', icon: 'plate', name: NAME.serial, fig: [serial, serial] });
      }
      if (pad) rows.push(padRow(pad, 'pad'));
      break;
    }
    case 'cannotRead':
      if (pad) rows.push(padRow(pad, 'pad', 'tick'));
      rows.push(...plannedHere(check));
      break;
    case 'cannotPlace':
      if (unit) rows.push(unitRow(unit, 'tick'));
      break;
    case 'notAssessed':
    case 'reading':
      if (pad) rows.push(padRow(pad, 'pad'));
      rows.push(...plannedHere(check));
      break;
    case 'pad': {
      if (pad) rows.push(padRow(pad, 'pad'));
      rows.push(...plannedHere(check));
      const submittal = check.planned?.records?.submittal;
      if (submittal) rows.push(submittalRow(submittal, undefined));
      break;
    }
    case 'side':
      if (pad) rows.push(padRow(pad, 'pad'));
      for (const c of check.candidates) {
        rows.push({
          key: `c-${c.tag}`,
          icon: 'unit',
          name: NAME.unit,
          tag: c.tag,
          ...(c.plannedPad ? { fig: [c.plannedPad, c.plannedPad] as const } : {}),
        });
      }
      break;
  }
  return rows;
}

/** The rows of the proposal 'drop-off not free': who stands on the pad, the delivery that was booked, and the unit it is for. */
export function dropOffRowsOf(holder: UnitCheck, proposal: Proposal): UnitRow[] {
  const lines = unitSentences(holder).proposals.find((p) => p.kind === 'drop_off_not_free')?.lines ?? [];
  const placed = holder.place.status === 'placed' ? holder.place.pad : undefined;
  const rows: UnitRow[] = [];
  if (proposal.standingUnit) rows.push({ key: 'unit', icon: 'unit', name: NAME.unit, tag: proposal.standingUnit });
  if (proposal.pad) {
    rows.push({
      key: 'here',
      icon: 'here',
      name: NAME.here,
      tag: proposal.pad,
      ...(placed && placed.id === proposal.pad ? { words: levelWords(placed.level) } : {}),
      end: 'cross',
      ...(lines[0] ? { said: lines[0] } : {}),
    });
  }
  rows.push({
    key: 'delivery',
    icon: 'order',
    name: NAME.delivery,
    tag: proposal.delivery,
    ...(proposal.bookedDate ? { fig: day(proposal.bookedDate) } : {}),
    ...(lines[1] ? { said: lines[1] } : {}),
  });
  if (proposal.bookedUnit) rows.push({ key: 'planned', icon: 'planned', name: NAME.planned, tag: proposal.bookedUnit });
  return rows;
}
