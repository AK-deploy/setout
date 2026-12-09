/**
 * Every sentence of a unit check, in both languages, from one function. The screen, the tool and the message
 * say one answer in the same words: the outcome, the sentence after it, the reasons with their next steps,
 * the basis lines, the nearest lines and the proposals.
 *
 * The sentences are fixed pairs. Code only puts in the tag, the pad, the level, the day and the ids that the
 * stored record holds. A fact the record does not hold is not written: it is left out, or, where the answer
 * cannot be said without it, the function throws and says which fact is missing. Nothing stands in for it.
 * The outcome words are `UNIT_ANSWER` in shared/words.ts; the place sentences are `placeWords`; the record
 * phrases are `recordWords`. None of them is typed again here.
 */

import { TWO_PHOTO_PLACE } from '../place/carry.js';
import type { Place, PlaceBasis } from '../place/place.js';
import { placeWords } from '../place/words.js';
import { dayMonth, recordWords } from '../records.js';
import { UNIT_ANSWER, WORDS, fill, type Lang, type Pair, type Vars } from '../words.js';
import type { CannotReadReason, HiddenPart, Proposal, ProposalKind, UnitBasis, UnitCheck } from './types.js';

/** A pair that may be English in both slots: the screen marks it lang="en". */
export interface Said extends Pair {
  readonly englishOnly?: true;
}

const both = (pair: Pair, en: Vars, hi: Vars = en): Pair => ({ en: fill(pair.en, en), hi: fill(pair.hi, hi) });
const join = (pairs: readonly Pair[]): Pair => ({ en: pairs.map((p) => p.en).join(' '), hi: pairs.map((p) => p.hi).join(' ') });
const capital = (text: string): string => (text === '' ? text : text[0]!.toUpperCase() + text.slice(1));

/** 1st, 2nd, 3rd, 4th, 11th, 12th, 13th, 21st; in Hindi the form agent-surface.md writes, `4वें`. */
export function ordinal(n: number, lang: Lang): string {
  if (lang === 'hi') return `${n}वें`;
  const last = Math.abs(n) % 100;
  if (last >= 11 && last <= 13) return `${n}th`;
  const suffix = ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[last % 10] ?? 'th';
  return `${n}${suffix}`;
}

const CLOCK = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true });

/** The local time of a stamp, '3:52 pm', the same string in both languages. Throws for a stamp that is not a time. */
export function clock(iso: string): string {
  return CLOCK.format(new Date(iso)).replace(/[\u202f\u00a0]/g, ' ');
}

/** The sample job, the tool and the README say this once, in English. */
export const tableNotice =
  'This case runs on a table: a floor sheet at 1:50 and boxes with printed sample plates. The records are sample data. We have not photographed a real plant room.';

export const HIDDEN: Record<HiddenPart, Pair> = {
  first: { en: 'First characters hidden.', hi: 'शुरू के अक्षर ढके हैं।' },
  last: { en: 'Last characters hidden.', hi: 'आख़िरी अक्षर ढके हैं।' },
  some: { en: 'Some characters hidden.', hi: 'कुछ अक्षर ढके हैं।' },
};

const NEXT_RETAKE: Pair = { en: 'Move what covers the plate. Take the photo again.', hi: 'प्लेट के ऊपर जो भी है, उसे हटाएँ। फ़ोटो फिर से लें।' };

/** Why a plate could not be read, and the one next step. For `characters_hidden` the reason is the whole sentence of HIDDEN, chosen by `hidden`. */
export const CANNOT_READ: Record<CannotReadReason, { reason: Pair; nextStep: Pair }> = {
  characters_hidden: { reason: HIDDEN.some, nextStep: NEXT_RETAKE },
  glare: {
    reason: { en: 'Light is shining off the plate.', hi: 'प्लेट पर चमक पड़ रही है।' },
    nextStep: { en: 'Move to one side until the shine is gone. Take the photo again.', hi: 'थोड़ा हटकर खड़े हों ताकि चमक न पड़े। फ़ोटो फिर से लें।' },
  },
  out_of_focus: {
    reason: { en: 'The plate is out of focus.', hi: 'प्लेट धुँधली है।' },
    nextStep: { en: 'Hold the phone still. Tap the plate to focus. Take the photo again.', hi: 'फ़ोन हिलने न दें। प्लेट पर टैप करके फ़ोकस करें। फ़ोटो फिर से लें।' },
  },
  too_small: {
    reason: { en: 'The plate is too small in the photo.', hi: 'फ़ोटो में प्लेट बहुत छोटी है।' },
    nextStep: { en: 'Step closer so the plate is larger. Keep the sheet in view.', hi: 'पास जाएँ ताकि प्लेट बड़ी दिखे। शीट फ़ोटो में रहे।' },
  },
  no_plate_found: {
    reason: { en: 'No plate was found in the photo.', hi: 'फ़ोटो में कोई प्लेट नहीं मिली।' },
    nextStep: { en: 'Aim the centre mark at the plate. Take the photo again.', hi: 'बीच का निशान प्लेट पर रखें। फ़ोटो फिर से लें।' },
  },
};

/** The fixed pairs of this feature. A `{name}` is filled by the caller or by `unitSentences`. */
export const UNIT_WORDS = {
  rightLine: { en: '{tag} on pad {pad}, Level {n}, as planned.', hi: '{tag} पैड {pad} पर, लेवल {n}, प्लान के अनुसार।' },
  planned: { en: '{tag} is planned for pad {pad}, Level {n}.', hi: '{tag} का प्लान पैड {pad}, लेवल {n} पर है।' },
  noLine: { en: 'No order line has this model or serial.', hi: 'किसी ऑर्डर लाइन में यह मॉडल या सीरियल नहीं है।' },
  nearestHead: { en: 'Nearest order lines', hi: 'सबसे पास की ऑर्डर लाइनें' },
  modelDiffers: { en: 'model differs at the {nth} character', hi: 'मॉडल {nth} अक्षर पर अलग है' },
  serialDiffers: { en: 'serial differs at the {nth} character', hi: 'सीरियल {nth} अक्षर पर अलग है' },
  nothingMatched: { en: 'Nothing was matched.', hi: 'कुछ भी मिलाया नहीं गया।' },
  neededBy: { en: 'Needed by: {activity}', hi: 'इसकी ज़रूरत: {activity}' },
  serialRead: { en: 'Serial read', hi: 'पढ़ा सीरियल' },
  modelRead: { en: 'Model read', hi: 'पढ़ा मॉडल' },
  orderLine: { en: 'Order line', hi: 'ऑर्डर लाइन' },
  plate: { en: 'Plate', hi: 'प्लेट' },
  plateReadBy: { en: 'Plate read by {model}', hi: 'प्लेट {model} ने पढ़ी' },
  comparedInCode: { en: 'Compared in code, character for character', hi: 'कोड में मिलान, अक्षर-दर-अक्षर' },
  plateMatches: { en: 'Plate: {tag}, matches {line}.', hi: 'प्लेट: {tag}, {line} से मेल खाती है।' },
  plannedHere: { en: 'Planned here', hi: 'यहाँ का प्लान' },
  padHead: { en: 'Pad {pad}, Level {n}', hi: 'पैड {pad}, लेवल {n}' },
  unitLabel: { en: 'Unit', hi: 'यूनिट' },
  order: { en: 'Order', hi: 'ऑर्डर' },
  delivery: { en: 'Delivery', hi: 'डिलीवरी' },
  submittal: { en: 'Submittal', hi: 'सबमिटल' },
  noModelCall: { en: 'No model call.', hi: 'मॉडल कॉल नहीं हुई।' },
  deliveryIssue: {
    en: 'Proposed for Amber: delivery issue on {d}, wrong location. Waiting for a person.',
    hi: 'Amber के लिए प्रस्ताव: डिलीवरी {d} पर इश्यू, ग़लत लोकेशन। इंसान का इंतज़ार।',
  },
  dropoffConfirmed: { en: 'Delivery {d}: drop-off location confirmed.', hi: 'डिलीवरी {d}: ड्रॉप-ऑफ़ की जगह कन्फ़र्म।' },
  waiting: { en: 'Waiting for a person.', hi: 'इंसान के फ़ैसले का इंतज़ार।' },
  dropoffHead: { en: 'Drop-off not free', hi: 'ड्रॉप-ऑफ़ खाली नहीं' },
  dropoffLine: {
    en: '{u} stands on pad {p}. Pad {p} is booked for delivery {d} ({v}) on {date}.',
    hi: '{u} पैड {p} पर रखा है। पैड {p} {date} को डिलीवरी {d} ({v}) के लिए बुक है।',
  },
  dropoffLineNoUnit: {
    en: '{u} stands on pad {p}. Pad {p} is booked for delivery {d} on {date}.',
    hi: '{u} पैड {p} पर रखा है। पैड {p} {date} को डिलीवरी {d} के लिए बुक है।',
  },
  dropoffProposal: {
    en: 'Proposed for Amber: move delivery {d} or clear pad {p}. Waiting for a person.',
    hi: 'Amber के लिए प्रस्ताव: डिलीवरी {d} की तारीख़ बदलें या पैड {p} खाली करें। इंसान का इंतज़ार।',
  },
  decidedInCode: { en: 'Decided in code from the place and the records.', hi: 'जगह और रिकॉर्ड से कोड में तय हुआ।' },
  withdrawn: { en: 'Withdrawn {time}: pad {p} is free again.', hi: '{time} पर वापस लिया: पैड {p} फिर खाली है।' },
  notSent: { en: 'The proposal of {time} was not sent.', hi: '{time} का प्रस्ताव भेजा नहीं गया।' },
  nowStands: { en: '{u} now stands on pad {p}, as planned.', hi: '{u} अब पैड {p} पर है, प्लान के अनुसार।' },
  notRight: { en: 'Not right', hi: 'सही नहीं' },
  dismiss: { en: 'Dismiss', hi: 'ख़ारिज करें' },
  approve: { en: 'Approve', hi: 'मंज़ूर करें' },
  checkThisUnit: { en: 'Check this unit', hi: 'यह यूनिट जाँचें' },
  checkAUnit: { en: 'Check a unit', hi: 'यूनिट जाँचें' },
  retake: { en: 'Retake', hi: 'दोबारा लें' },
  tryAgainHere: { en: 'Try again from here', hi: 'यहीं से फिर कोशिश करें' },
  tryAgain: { en: 'Try again', hi: 'फिर कोशिश करें' },
  twoPhotos: { en: 'Take two photos', hi: 'दो फ़ोटो लें' },
  tellProcurement: { en: 'Tell procurement', hi: 'प्रोक्योरमेंट को बताएँ' },
  unitCheck: { en: 'Unit check', hi: 'यूनिट की जाँच' },
  firstPhoto: { en: 'First photo', hi: 'पहली फ़ोटो' },
  nowThePlate: { en: 'Now the plate, close up', hi: 'अब प्लेट, पास से' },
  photographPlate: { en: 'Photograph the plate', hi: 'प्लेट की फ़ोटो लें' },
  agentReceives: { en: 'What an agent receives', hi: 'एजेंट को यह मिलता है' },
  deliveryRow: { en: 'Delivery {d}, {v}', hi: 'डिलीवरी {d}, {v}' },
  padBooked: { en: 'Pad {p}, booked {date}', hi: 'पैड {p}, {date} को बुक' },
  unitRow: { en: 'Unit {u}', hi: 'यूनिट {u}' },
  plannedPad: { en: 'Planned: pad {p}', hi: 'प्लान: पैड {p}' },
  nowOnPad: { en: 'Now on pad {p}', hi: 'अभी पैड {p} पर' },
} as const satisfies Record<string, Pair>;

/** The two lines of agent-surface.md section 5 that no place sentence holds. */
const TEXT_MATCHED_EXACTLY: Pair = {
  en: 'Text matched exactly. A model read the plate. Code compared every character with the record. O and 0 are never treated as the same.',
  hi: 'लिखा हुआ हूबहू मिला। प्लेट मॉडल ने पढ़ी। कोड ने हर अक्षर रिकॉर्ड से मिलाया। O और 0 को कभी एक नहीं माना जाता।',
};
const SEEN_BY_EYE: Pair = {
  en: 'Seen by eye. A model looked at the photo. Nothing was measured.',
  hi: 'देखकर बताया गया। मॉडल ने फ़ोटो देखी। कुछ नापा नहीं गया।',
};

/** The place part of a basis is read from placeWords, never typed again. */
const placeBasis = (basis: PlaceBasis): Pair => placeWords({ status: 'placed', basis, sheet: '', level: 0, aimAt: 'unit' }).basis;

/** The basis lines of agent-surface.md section 5. */
export const UNIT_BASIS: Record<UnitBasis, Pair> = {
  text_matched_exactly: TEXT_MATCHED_EXACTLY,
  seen_by_eye: SEEN_BY_EYE,
  placed_by_geometry: placeBasis('placed_by_geometry'),
  placed_from_photo_before: placeBasis('placed_from_photo_before'),
};

/**
 * The basis sentence of the place part of one check: placed by geometry, from the photo before, or decided with no model.
 * Undefined for a place that cannot be stated with no sheet in view, the code covered or the code too small: no pose exists, so nothing was placed from a code.
 */
export function basisOf(check: Pick<UnitCheck, 'place'>): Pair | undefined {
  return placeWords(check.place).basis;
}

export interface PlannedRow {
  key: 'unit' | 'order' | 'delivery' | 'submittal';
  label: Pair;
  value: Pair;
}
export interface NearSentence {
  id: string;
  /** 'PO 1045 line 3: serial differs at the 5th character' */
  line: Pair;
  /** 'Serial differs at the 5th character', for under a table row. */
  row: Pair;
}
export interface ProposalSentences {
  kind: ProposalKind;
  delivery: string;
  /** 'Drop-off not free', for the one kind that has a head. */
  head?: Pair;
  lines: Pair[];
  /** True when the lines are the withdrawn ones. */
  withdrawn: boolean;
}
export interface NotAssessedSentences {
  lead: Pair;
  /** The reason: the no-model sentence, or the provider's own sentence in English only. Absent when the record holds none. */
  why?: Said;
}
export interface UnitSentences {
  outcome?: Pair;
  /** The sentence after the outcome. */
  sentence?: Pair;
  /** The reason of a refusal, alone. */
  reason?: Pair;
  nextStep?: Pair;
  placeLine?: Pair;
  plannedList: PlannedRow[];
  plateLine?: Pair;
  needed?: Pair;
  margin?: Pair;
  nearest: NearSentence[];
  proposals: ProposalSentences[];
  withdrew: Pair[];
  basis: Pair[];
  notAssessed?: NotAssessedSentences;
}

/** The notice of the sample's order line, 'PO 1045 line 3' in Hindi: 'PO 1045 लाइन 3'. */
export const idHi = (id: string): string => id.replace(/ line (\d+)$/, ' लाइन $1');

function required<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`The unit check does not hold ${what}, so its sentence cannot be written.`);
  return value;
}

function plannedWords(check: UnitCheck): Pair | undefined {
  const unit = check.unit;
  if (unit?.plannedPad === undefined || unit.plannedLevel === undefined) return undefined;
  return both(UNIT_WORDS.planned, { tag: unit.tag, pad: unit.plannedPad, n: unit.plannedLevel });
}

function withdrawnWords(pad: string, at: string): Pair {
  return both(UNIT_WORDS.withdrawn, { time: clock(at), p: pad });
}

function proposalSentences(check: UnitCheck, proposal: Proposal): ProposalSentences {
  const out: ProposalSentences = { kind: proposal.kind, delivery: proposal.delivery, lines: [], withdrawn: false };
  const d = { d: proposal.delivery };
  if (proposal.withdrawn) {
    const pad = required(proposal.pad, `the pad of the withdrawn proposal for delivery ${proposal.delivery}`);
    out.withdrawn = true;
    out.lines = [withdrawnWords(pad, proposal.withdrawn.at), both(UNIT_WORDS.notSent, { time: clock(check.createdAt) })];
    return out;
  }
  if (proposal.kind === 'delivery_issue') {
    out.lines = [both(UNIT_WORDS.deliveryIssue, d)];
  } else if (proposal.kind === 'drop_off_confirmed') {
    out.lines = [both(UNIT_WORDS.dropoffConfirmed, d), UNIT_WORDS.waiting];
  } else {
    const p = required(proposal.pad, `the pad of the drop-off proposal for delivery ${proposal.delivery}`);
    const u = required(proposal.standingUnit, `the unit that stands on pad ${p}`);
    const day = required(proposal.bookedDate, `the booked day of delivery ${proposal.delivery}`);
    const vars = { u, p, d: proposal.delivery, date: dayMonth(day, 'en') };
    const varsHi = { ...vars, date: dayMonth(day, 'hi') };
    const line =
      proposal.bookedUnit !== undefined
        ? both(UNIT_WORDS.dropoffLine, { ...vars, v: proposal.bookedUnit }, { ...varsHi, v: proposal.bookedUnit })
        : both(UNIT_WORDS.dropoffLineNoUnit, vars, varsHi);
    out.head = UNIT_WORDS.dropoffHead;
    out.lines = [line, both(UNIT_WORDS.dropoffProposal, { d: proposal.delivery, p })];
  }
  return out;
}

/** 'Not assessed' as a heading: WORDS.notAssessed without its count, first letter capital. */
function notAssessedLead(): Pair {
  const bare = both(WORDS.notAssessed, { n: '' });
  return { en: capital(bare.en.trim()), hi: bare.hi.trim() };
}

function outcomeOf(check: UnitCheck): Pair | undefined {
  switch (check.outcome) {
    case 'right_unit_right_place':
      return UNIT_ANSWER.right;
    case 'right_model_planned_elsewhere':
      return UNIT_ANSWER.elsewhere;
    case 'on_no_order':
      return UNIT_ANSWER.noOrder;
    case 'cannot_read_plate':
      return UNIT_ANSWER.cannotRead;
    case 'cannot_place':
      return required(placeWords(check.place).outcome, 'the outcome of a place that cannot be stated');
    case 'model_only':
    case 'no_planned_pad':
      return undefined;
    case null:
      return check.plate.status === 'not_assessed' ? notAssessedLead() : undefined;
  }
}

/** The reason a plate could not be read, as the sentence of HIDDEN or CANNOT_READ. */
function cannotReadReason(check: UnitCheck): Pair {
  const reason = check.plate.reason;
  if (reason === undefined || !(reason in CANNOT_READ)) throw new Error('The unit check says the plate cannot be read but holds no reason for it.');
  const why = reason as CannotReadReason;
  if (why === 'characters_hidden' && check.plate.hidden !== undefined) return HIDDEN[check.plate.hidden];
  return CANNOT_READ[why].reason;
}

/** Every sentence of one answer, filled from the stored record only. */
export function unitSentences(check: UnitCheck): UnitSentences {
  const place: Place = check.place;
  const words = placeWords(place, { twoPhotos: TWO_PHOTO_PLACE });
  const out: UnitSentences = { plannedList: [], nearest: [], proposals: [], withdrew: [], basis: [] };

  const outcome = outcomeOf(check);
  if (outcome !== undefined) out.outcome = outcome;

  switch (check.outcome) {
    case 'right_unit_right_place': {
      const unit = required(check.unit, 'the unit');
      const pad = required(place.status === 'placed' ? place.pad : undefined, 'the pad of the place');
      out.sentence = both(UNIT_WORDS.rightLine, { tag: unit.tag, pad: pad.id, n: pad.level });
      break;
    }
    case 'right_model_planned_elsewhere': {
      const planned = required(plannedWords(check), 'the pad this unit is planned for');
      out.sentence = join([required(words.line, 'the place line'), planned]);
      break;
    }
    case 'on_no_order':
      out.sentence = UNIT_WORDS.noLine;
      break;
    case 'cannot_read_plate': {
      out.reason = cannotReadReason(check);
      out.sentence = join([out.reason, UNIT_WORDS.nothingMatched]);
      out.nextStep = CANNOT_READ[check.plate.reason as CannotReadReason].nextStep;
      break;
    }
    case 'cannot_place':
      if (words.reason !== undefined) {
        out.reason = words.reason;
        out.sentence = words.reason;
      }
      break;
    default:
      break;
  }
  if (out.nextStep === undefined && place.status === 'cannot_place' && words.nextStep !== undefined) out.nextStep = words.nextStep;

  // The place half.
  if (place.status === 'placed' && place.pad !== undefined) {
    out.placeLine = words.short;
  } else {
    const parts = [words.line, words.reason].filter((p): p is Pair => p !== undefined);
    if (parts.length > 0) out.placeLine = join(parts);
  }
  if (words.margin !== undefined) out.margin = words.margin;

  // What is planned at the pad the person aimed at.
  const at = check.planned?.unit;
  if (at !== undefined) {
    const what = at.what !== undefined ? { en: `${at.tag}, ${at.what}`, hi: `${at.tag}, ${at.whatHi ?? at.what}` } : { en: at.tag, hi: at.tag };
    out.plannedList.push({ key: 'unit', label: UNIT_WORDS.unitLabel, value: what });
    const records = check.planned?.records;
    if (records?.orderLine) out.plannedList.push({ key: 'order', label: UNIT_WORDS.order, value: recordWords.orderLine(records.orderLine) });
    if (records?.delivery) out.plannedList.push({ key: 'delivery', label: UNIT_WORDS.delivery, value: recordWords.delivery(records.delivery) });
    if (records?.submittal) out.plannedList.push({ key: 'submittal', label: UNIT_WORDS.submittal, value: recordWords.submittal(records.submittal) });
  }

  // The plate half under a 'Cannot place'.
  if (place.status === 'cannot_place' && check.unit !== undefined && check.unitRecords?.orderLine !== undefined) {
    const line = recordWords.orderLine(check.unitRecords.orderLine);
    const matches = both(UNIT_WORDS.plateMatches, { tag: check.unit.tag, line: line.en }, { tag: check.unit.tag, line: line.hi });
    const planned = plannedWords(check);
    out.plateLine = planned !== undefined ? join([matches, planned]) : matches;
  }

  if (check.unitRecords?.activity !== undefined) {
    const activity = recordWords.activity(check.unitRecords.activity);
    out.needed = both(UNIT_WORDS.neededBy, { activity: activity.en }, { activity: activity.hi });
  }

  for (const near of check.nearest) {
    const differs = near.field === 'model' ? UNIT_WORDS.modelDiffers : UNIT_WORDS.serialDiffers;
    const text = both(differs, { nth: ordinal(near.differsAt, 'en') }, { nth: ordinal(near.differsAt, 'hi') });
    out.nearest.push({
      id: near.id,
      line: { en: `${near.id}: ${text.en}`, hi: `${idHi(near.id)}: ${text.hi}` },
      row: { en: capital(text.en), hi: capital(text.hi) },
    });
  }

  for (const proposal of check.proposals) out.proposals.push(proposalSentences(check, proposal));
  for (const w of check.withdrew) out.withdrew.push(withdrawnWords(w.pad, w.at));

  // The basis lines, in order.
  const read = check.plate.status === 'read' || check.plate.status === 'cannot_read';
  if (read && check.model !== '') out.basis.push(both(UNIT_WORDS.plateReadBy, { model: check.model }));
  if (check.plate.basis !== undefined) out.basis.push(UNIT_WORDS.comparedInCode);
  if (words.basisShort !== undefined) out.basis.push(words.basisShort);

  if (check.plate.status === 'not_assessed') {
    const lead = notAssessedLead();
    if (check.plate.reason === 'no_model') out.notAssessed = { lead, why: WORDS.noModelHead };
    else if (check.plate.failure !== undefined) out.notAssessed = { lead, why: { en: check.plate.failure.message, hi: check.plate.failure.message, englishOnly: true } };
    else out.notAssessed = { lead };
  }

  return out;
}

const SIDE = {
  rightModelHere: 'Right model at this pad. The records hold no serial to tell units apart.',
  modelOnRecordNoSerial: 'This model is on an order line. The records hold no serial to tell units apart.',
  modelOnPlateNoSerial: 'This model is on an order line. The plate shows no serial to tell units apart.',
  noPlannedPad: (tag: string, line: string) => `${tag} is on ${line}. The records give it no planned pad.`,
} as const;

/**
 * The English sentence of a side answer, marked English only: no Hindi exists for it until the owner supplies words.
 * Undefined for any other answer, and for a `no_planned_pad` whose record names no tag or no order line.
 */
export function sideAnswer(check: UnitCheck): (Said & { readonly englishOnly: true }) | undefined {
  const say = (en: string) => ({ en, hi: en, englishOnly: true as const });
  if (check.outcome === 'model_only') {
    if (check.why === 'no_serial_on_plate') return say(SIDE.modelOnPlateNoSerial);
    if (check.why === 'no_serial_on_record') {
      const aimedAt = check.planned?.unit?.tag;
      const here = aimedAt !== undefined && check.candidates.some((c) => c.tag === aimedAt);
      return say(here ? SIDE.rightModelHere : SIDE.modelOnRecordNoSerial);
    }
    return undefined;
  }
  if (check.outcome === 'no_planned_pad') {
    const line = check.compared.find((c) => c.match)?.id;
    if (check.unit === undefined || line === undefined) return undefined;
    return say(SIDE.noPlannedPad(check.unit.tag, line));
  }
  return undefined;
}
