/**
 * The fixed lines of the messages the product sends to a crew (W/final/words/messages.md, sections 1 and 2), in English and Hindi,
 * and the small functions that build one line from data. Fixed words only: the other ten crew languages get these lines in English.
 * The server and the browser import this one module. Hindi has not been read by a native reviewer.
 */

import type { Report } from './api.js';
import { BRAND } from './brand.js';
import { type Finding, type FindingStatus, STATUS_LABEL } from './findings.js';
import { type WordedLanguage, wordedLanguage } from './languages.js';
import { type Lang, type Pair, WORDS, fill, kindPair, needLine, plain, splitLabel, whereText } from './words.js';
import { dayMonth, recordWords } from './records.js';
import type { Proposal, UnitCheck } from './unit/types.js';
import { UNIT_BASIS, UNIT_WORDS, basisOf, clock, sideAnswer, unitSentences } from './unit/words.js';

export interface MessageWords {
  /** The mark that ends a sentence. */
  stop: string;
  /** Opens an issue: {name} is filled from BRAND.name by the caller, with {project} and {date}. */
  siteCheck: string;
  /** Opens a day report: {name}, {project}, {date}. */
  dayReport: string;
  /** Ends in a colon and a space: free text follows. */
  standard: string;
  confirmed: string;
  notConfirmed: string;
  /** Ends in a colon and a space: free text follows. */
  todo: string;
  /** Ends in a colon and a space: free text follows. */
  assign: string;
  safety: string;
  differences: string;
  checked: string;
  unsure: string;
  pass: string;
  passBuilt: string;
  confirmOnSite: string;
  check: string;
  severity: Record<'high' | 'medium' | 'low', string>;
  finding: Record<FindingStatus, string>;
}

export const MESSAGE_WORDS: Record<WordedLanguage, MessageWords> = {
  en: {
    stop: '.',
    siteCheck: '{name} site check. {project}, {date}.',
    dayReport: '{name} site check, day report. {project}, {date}.',
    standard: 'Standard: ',
    confirmed: 'Confirmed by a person.',
    notConfirmed: 'Not yet confirmed by a person.',
    todo: 'To do: ',
    assign: 'Assign to: ',
    safety: 'Safety: {n}',
    differences: 'Differences: {n}',
    checked: '{n} elements checked.',
    unsure: 'Cannot judge: {c}. Not assessed: {n}.',
    // The hyphen of sign‑off is U+2011, the non-breaking hyphen (settled point 8): the word never breaks across a line.
    pass: 'No difference seen: {n}. That is not a sign‑off.',
    passBuilt: 'Seen built: {n}. Position and size not checked.',
    confirmOnSite: 'Confirm on site.',
    check: 'Check {id}',
    severity: { high: 'High severity', medium: 'Medium severity', low: 'Low severity' },
    finding: STATUS_LABEL,
  },
  hi: {
    stop: '।',
    siteCheck: '{name} साइट जाँच। {project}, {date}।',
    dayReport: '{name} साइट जाँच, दिन की रिपोर्ट। {project}, {date}।',
    standard: 'स्टैंडर्ड: ',
    confirmed: 'इंसान ने पुष्टि की।',
    notConfirmed: 'इंसान ने अभी पुष्टि नहीं की।',
    todo: 'करना है: ',
    assign: 'किसे सौंपें: ',
    safety: 'सेफ़्टी: {n}',
    differences: 'अंतर: {n}',
    checked: '{n} एलिमेंट जाँचे गए।',
    unsure: 'तय नहीं हो सका: {c}। जाँचा नहीं गया: {n}।',
    pass: 'कोई अंतर नहीं दिखा: {n}। यह मंज़ूरी नहीं है।',
    passBuilt: 'बना हुआ दिखा: {n}। जगह और साइज़ नहीं जाँचे गए।',
    confirmOnSite: 'साइट पर पुष्टि करें।',
    check: 'जाँच {id}',
    severity: { high: 'गंभीर', medium: 'मध्यम गंभीरता', low: 'कम गंभीरता' },
    finding: {
      as_designed: 'बना दिखा',
      missing: 'नहीं बना',
      shifted: 'जगह से हटा',
      different: 'ड्रॉइंग से अलग',
      cannot_judge: 'तय नहीं हो सका',
      not_assessed: 'जाँचा नहीं गया',
    },
  },
};

// The English months are a fixed list because the browser and Node do not agree on "Sep" and "Sept".
const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/** A day written "2026-12-08" as "8 Dec 2026" or "8 दिसंबर 2026" (Latin digits). Anything that is not a day throws. */
export function messageDate(day: string, lang: WordedLanguage): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  const y = m ? Number(m[1]) : 0;
  const mo = m ? Number(m[2]) : 0;
  const d = m ? Number(m[3]) : 0;
  if (!m || mo < 1 || mo > 12) throw new Error('messageDate: not a day: ' + day);
  if (lang === 'en') return `${d} ${EN_MONTHS[mo - 1]} ${y}`;
  return new Intl.DateTimeFormat('hi-IN-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, mo - 1, d)));
}

/** The short id the messages print: "k3f9a2c7". */
export function shortCheckId(id: string): string {
  return id.slice(0, 8);
}

/** "IS 456:2000 (plain and reinforced concrete); IS 13920:2016 (ductile detailing)" as "IS 456:2000, IS 13920:2016". */
export function standards(reference: string): string {
  return reference
    .split(';')
    .map((r) => r.replace(/\s*\(.*?\)\s*/g, '').trim())
    .filter(Boolean)
    .join(', ');
}

/** The trimmed text, with the full stop of the language added unless it already ends in a sentence mark. */
export function endSentence(text: string, lang: WordedLanguage): string {
  const t = text.trim();
  return /[.!?।۔]$/.test(t) ? t : t + MESSAGE_WORDS[lang].stop;
}

/** "Column B3, second floor: Not built", with no final mark. The grid reference keeps its ordinary hyphen (a message is pasted into WhatsApp, not set on a screen). */
export function findingTitle(f: Pick<Finding, 'kind' | 'label' | 'status'>, lang: WordedLanguage): string {
  const { what, where } = splitLabel(f.label);
  let name = what;
  if (lang === 'hi') {
    const k = kindPair(f.kind);
    if (k && name.startsWith(k.en)) name = k.hi + name.slice(k.en.length);
  }
  const place = where ? whereText(where, lang) : '';
  return `${name}${place ? `, ${place}` : ''}: ${MESSAGE_WORDS[lang].finding[f.status]}`;
}

export function confirmedState(f: Pick<Finding, 'decision'>, lang: WordedLanguage): string {
  const w = MESSAGE_WORDS[lang];
  return f.decision?.verdict === 'confirmed' ? w.confirmed : w.notConfirmed;
}

/** "Column B3, second floor: Not built. Confirmed by a person." */
export function findingLine(f: Pick<Finding, 'kind' | 'label' | 'status' | 'decision'>, lang: WordedLanguage): string {
  return `${findingTitle(f, lang)}${MESSAGE_WORDS[lang].stop} ${confirmedState(f, lang)}`;
}

/** "75 elements checked. 5 of 75 need a person." With nothing checked, only the first sentence. */
export function countLine(checked: number, needPerson: number, lang: WordedLanguage): string {
  const w = MESSAGE_WORDS[lang];
  if (checked === 0) return fill(w.checked, { n: 0 });
  return `${fill(w.checked, { n: checked })} ${needLine(needPerson, checked, lang)}${w.stop}`;
}

/** "Cannot judge: 3. Not assessed: 39." Nothing when both counts are 0. */
export function unsureLine(cannotJudge: number, notAssessed: number, lang: WordedLanguage): string | undefined {
  if (cannotJudge === 0 && notAssessed === 0) return undefined;
  return fill(MESSAGE_WORDS[lang].unsure, { c: cannotJudge, n: notAssessed });
}

/** The line about the elements with no difference: the first build's, or, after the repair, "seen built". */
export function passLine(count: number, lang: WordedLanguage, seenBuilt = false): string {
  const w = MESSAGE_WORDS[lang];
  return fill(seenBuilt ? w.passBuilt : w.pass, { n: count });
}

export function limitsLine(lang: WordedLanguage): string {
  return `${WORDS.limitVisual[lang]} ${MESSAGE_WORDS[lang].confirmOnSite}`;
}

export function simulatedLine(lang: WordedLanguage): string {
  return WORDS.limitSim[lang];
}

export interface IssueMessageInput {
  /** The crew language code. */
  language: string;
  /** The project's name as stored; the middle dot is taken out here. */
  project: string;
  /** The local day of the check, YYYY-MM-DD. */
  day: string;
  finding: Pick<Finding, 'severity' | 'reference' | 'decision'>;
  /** Line 2 without its final mark: the draft's `title`. */
  title: string;
  /** {what_was_seen}: the draft's `description`. */
  seen: string;
  /** {action}: the draft's `action`. */
  action: string;
  assignee?: string;
  /** True when the check ran on the virtual site. */
  simulated: boolean;
  checkId: string;
}

/** The issue as one text, line by line as messages.md lays it out. Free text is joined, never passed through fill(), so a brace typed by a person stays. */
export function issueMessage(input: IssueMessageInput): string {
  const lang = wordedLanguage(input.language);
  const w = MESSAGE_WORDS[lang];
  const std = standards(input.finding.reference);
  const severity = [input.finding.severity === 'none' ? '' : `${w.severity[input.finding.severity]}${w.stop}`, std ? `${w.standard}${std}${w.stop}` : ''].filter(Boolean).join(' ');
  const assignee = (input.assignee ?? '').trim();
  const lines = [
    fill(w.siteCheck, { name: BRAND.name, project: plain(input.project), date: messageDate(input.day, lang) }),
    endSentence(input.title, lang),
    input.seen.trim(),
    severity,
    confirmedState(input.finding, lang),
    w.todo + input.action.trim(),
    assignee ? w.assign + assignee : '',
    input.simulated ? simulatedLine(lang) : '',
    limitsLine(lang),
    fill(w.check, { id: shortCheckId(input.checkId) }),
  ];
  return lines.filter(Boolean).join('\n');
}

export interface ReportMessageInput {
  language: string;
  project: string;
  /** YYYY-MM-DD. */
  day: string;
  /** The report as the server returned it. */
  report: Report;
  /** True when at least one of the day's checks ran on the virtual site. */
  simulated: boolean;
}

/** The day report as one text. It carries no check id: a day can hold several checks. */
export function reportMessage(input: ReportMessageInput): string {
  const lang = wordedLanguage(input.language);
  const w = MESSAGE_WORDS[lang];
  const r = input.report;
  const lines = [fill(w.dayReport, { name: BRAND.name, project: plain(input.project), date: messageDate(input.day, lang) }), r.headline];
  const noCheck = r.safety.length === 0 && r.deviations.length === 0 && r.progress.length === 0 && r.actions.length === 0;
  if (!noCheck) {
    lines.push(fill(w.safety, { n: r.safety.length }), ...r.safety);
    lines.push(fill(w.differences, { n: r.deviations.length }), ...r.deviations);
    lines.push(...r.progress);
    for (const a of r.actions) lines.push(w.todo + a);
  }
  if (input.simulated) lines.push(simulatedLine(lang));
  lines.push(limitsLine(lang));
  return lines.filter(Boolean).join('\n');
}

/*
 * The text of a unit check and of a proposal (messages.md sections 3 and 4). Every sentence that
 * shared/unit/words.ts holds is taken from `unitSentences`; the few lines below are the lines of
 * messages.md that it does not hold. They are fixed pairs, and code only puts in the ids and days
 * the stored check carries. A fact the check does not hold is left out, never filled in.
 */

/** The lines of sections 3 and 4 that shared/unit/words.ts does not hold. A line with no Hindi in messages.md is sent in English in both. */
export const UNIT_MESSAGE_WORDS = {
  head: { en: '{name} unit check {id}.', hi: '{name} यूनिट जाँच {id}।' },
  // messages.md writes this line in Hindi differently from UNIT_WORDS.neededBy ("इसकी ज़रूरत"); the message follows messages.md.
  needed: { en: 'Needed by: {activity}.', hi: 'इस काम के लिए चाहिए: {activity}।' },
  textMatched: { en: '{line}: text matched exactly.', hi: 'प्लेट {line} से अक्षर-अक्षर मिली।' },
  nearestHead: { en: UNIT_WORDS.nearestHead.en + ':', hi: UNIT_WORDS.nearestHead.hi + ':' },
} as const satisfies Record<string, Pair>;

/** The lines of section 4 that have no Hindi in messages.md: they are sent in English whichever the language. */
export const PROPOSAL_ENGLISH_ONLY = {
  noRecordChanged: 'No record has been changed.',
  approved: 'Approved by a person, {time}.',
  recordsCited: 'Records cited',
  delivery: 'Delivery {id}: {parts}',
  activity: 'Schedule activity: {activity}',
  unit: '{tag}: {parts}',
  plannedFor: 'planned for pad {pad}, Level {n}',
  booked: 'booked {date}',
  dropoff: 'drop-off location pad {pad}, Level {n}',
  basis: 'Basis: {parts}',
  padGeometry: 'pad placed by geometry.',
  padBefore: 'pad placed from the photo before this one.',
  plateMatched: 'Plate text matched exactly.',
  sample: 'Sample data. Photo check on a 1:50 table model. Visual check, not a survey.',
} as const;

/** The first sentence of a pair, in the language asked: "Placed by geometry." from the long basis line. */
function firstSentence(pair: Pair, lang: Lang): string {
  const text = pair[lang];
  const m = /^.*?[.।](?=\s|$)/.exec(text);
  return m ? m[0] : text;
}

/** The last sentence of a text. */
function lastSentence(text: string): string {
  return text.split(/(?<=[.।])\s+/).at(-1) ?? text;
}

function lineOnce(lines: string[], line: string | undefined): void {
  if (line !== undefined && line !== '' && !lines.includes(line)) lines.push(line);
}

/** The basis line of a unit check: how the place was found, then the order line the plate text matched, when it did. */
function basisLine(check: UnitCheck, lang: Lang): string | undefined {
  const place = basisOf(check);
  // No place part where no place came from a code.
  const parts: string[] = place === undefined ? [] : [check.place.status === 'placed' ? firstSentence(place, lang) : place[lang]];
  if (check.plate.basis === 'text_matched_exactly' && check.compared.some((c) => c.match)) {
    const line = check.unitRecords?.orderLine;
    parts.push(line !== undefined ? fill(UNIT_MESSAGE_WORDS.textMatched[lang], { line: recordWords.orderLine(line)[lang] }) : firstSentence(UNIT_BASIS.text_matched_exactly, lang));
  }
  return parts.length > 0 ? parts.join(' ') : undefined;
}

/** A proposal that no person has decided and that was not withdrawn. */
const isOpen = (p: Proposal): boolean => p.withdrawn === undefined && p.decision === undefined;

/**
 * The text of one unit check to send, as messages.md section 3 lays it out. A check with no answer
 * (still being read, or not asked) has no message: the function throws. English or Hindi; a sentence
 * that exists only in English (the two answers with no outcome word) stays English.
 */
export function unitCheckMessage(check: UnitCheck, lang: Lang): string {
  const s = unitSentences(check);
  const side = sideAnswer(check);
  if (s.outcome === undefined && side === undefined) throw new Error(`The unit check ${check.id} has no answer yet, so it has no message.`);
  const w = UNIT_MESSAGE_WORDS;
  const lines: string[] = [fill(w.head[lang], { name: BRAND.name, id: shortCheckId(check.id) })];
  if (s.outcome !== undefined) lines.push(endSentence(s.outcome[lang], lang));
  const said = s.sentence ?? side;
  if (said !== undefined) lines.push(endSentence(said[lang], lang));
  if (s.notAssessed?.why !== undefined) lines.push(endSentence(s.notAssessed.why[lang], lang));
  if (s.nextStep !== undefined) lines.push(endSentence(s.nextStep[lang], lang));
  if (check.outcome === 'on_no_order' && s.nearest.length > 0) {
    lines.push(w.nearestHead[lang]);
    for (const n of s.nearest.slice(0, 2)) lines.push(`- ${n.line[lang]}`);
  }
  // The answers that already say where the person is (the planned-elsewhere sentence, the plain success) do not say it twice.
  if (check.outcome !== 'right_unit_right_place' && check.outcome !== 'right_model_planned_elsewhere') lineOnce(lines, s.placeLine?.[lang]);
  lineOnce(lines, s.margin?.[lang]);
  lineOnce(lines, s.plateLine?.[lang]);
  if (check.unitRecords?.activity !== undefined) lines.push(fill(w.needed[lang], { activity: recordWords.activity(check.unitRecords.activity)[lang] }));
  lineOnce(lines, basisLine(check, lang));
  if (check.proposals.some(isOpen)) lines.push(UNIT_WORDS.waiting[lang]);
  else if (check.proposals.some((p) => p.decision?.verdict === 'confirmed')) lines.push(MESSAGE_WORDS[lang].confirmed);
  return lines.join('\n');
}

/** The records a proposal cites: the delivery's and the unit's, from what the check holds. */
function citedRecords(check: UnitCheck, proposal: Proposal): string[] {
  const E = PROPOSAL_ENGLISH_ONLY;
  const own = check.unitRecords?.delivery?.id === proposal.delivery;
  const bundle = own ? check.unitRecords : check.planned?.records?.delivery?.id === proposal.delivery ? check.planned?.records : undefined;
  const lines: string[] = [];
  const delivery = bundle?.delivery;
  if (bundle !== undefined && delivery !== undefined) {
    const at = delivery.dropoff_location;
    const parts = [
      bundle.tag,
      bundle.orderLine?.id,
      fill(E.booked, { date: dayMonth(delivery.date, 'en') }),
      typeof at === 'object' ? fill(E.dropoff, { pad: at.pad, n: at.level }) : undefined,
    ].filter((p): p is string => p !== undefined);
    lines.push(fill(E.delivery, { id: delivery.id, parts: parts.join(', ') }));
    if (bundle.activity !== undefined) lines.push(fill(E.activity, { activity: recordWords.activity(bundle.activity).en }));
  }
  const unit = check.unit;
  if (unit !== undefined && unit.tag !== bundle?.tag) {
    const parts = [
      check.unitRecords?.orderLine?.id,
      unit.plannedPad !== undefined && unit.plannedLevel !== undefined ? fill(E.plannedFor, { pad: unit.plannedPad, n: unit.plannedLevel }) : undefined,
    ].filter((p): p is string => p !== undefined);
    if (parts.length > 0) lines.push(fill(E.unit, { tag: unit.tag, parts: parts.join(', ') }));
  }
  return lines;
}

/**
 * The text of one proposal to send, as messages.md section 4 lays it out, for the kind it has. A
 * withdrawn proposal and a dismissed one give no message and the function throws: the screen does
 * not offer one. "Waiting for a person" is said until a person has approved it; then the line says
 * that a person approved it, and when. The lines of section 4 that have no Hindi are in English.
 */
export function proposalMessage(check: UnitCheck, proposal: Proposal, lang: Lang = 'en'): string {
  if (proposal.withdrawn !== undefined) throw new Error(`The proposal for delivery ${proposal.delivery} was withdrawn, so it has no message.`);
  if (proposal.decision?.verdict === 'dismissed') throw new Error(`The proposal for delivery ${proposal.delivery} was dismissed, so it has no message.`);
  const E = PROPOSAL_ENGLISH_ONLY;
  const s = unitSentences(check).proposals.find((p) => p.kind === proposal.kind && p.delivery === proposal.delivery && !p.withdrawn);
  if (s === undefined) throw new Error(`The unit check ${check.id} holds no proposal for delivery ${proposal.delivery}.`);
  const waiting = UNIT_WORDS.waiting[lang];
  // The proposal sentences end in their own short waiting sentence ("Waiting for a person.", "इंसान का इंतज़ार।"): the last sentence of the pair.
  const tail = lastSentence(UNIT_WORDS.deliveryIssue[lang]);
  const facts: string[] = [];
  let ask: string | undefined;
  if (s.head !== undefined) facts.push(endSentence(s.head[lang], lang));
  for (const line of s.lines) {
    const text = line[lang];
    if (text === waiting) continue;
    if (text.endsWith(` ${tail}`)) ask = text.slice(0, -tail.length - 1);
    else facts.push(text);
  }
  const state = proposal.decision?.verdict === 'confirmed' ? fill(E.approved, { time: clock(proposal.decision.at) }) : waiting;
  const out: string[] = facts.length > 0 ? [...facts, ''] : [];
  if (ask !== undefined) out.push(ask);
  out.push(`${state} ${E.noRecordChanged}`, '');
  const cited = citedRecords(check, proposal);
  out.push(E.recordsCited, ...cited.map((c) => `- ${c}`), `- ${BRAND.name} unit check ${shortCheckId(check.id)}`, '');
  const basis: string[] = [];
  if (check.place.status === 'placed') basis.push(check.place.basis === 'placed_from_photo_before' ? E.padBefore : E.padGeometry);
  if (check.plate.basis === 'text_matched_exactly') basis.push(E.plateMatched);
  if (basis.length > 0) out.push(fill(E.basis, { parts: basis.join(' ') }));
  if (check.sample) out.push(E.sample);
  while (out[out.length - 1] === '') out.pop();
  return out.join('\n');
}
