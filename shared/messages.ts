/**
 * The fixed lines of the messages the product sends to a crew (W/final/words/messages.md, sections 1 and 2), in English and Hindi,
 * and the small functions that build one line from data. Fixed words only: the other ten crew languages get these lines in English.
 * The server and the browser import this one module. Hindi has not been read by a native reviewer.
 */

import type { Report } from './api.js';
import { BRAND } from './brand.js';
import { type Finding, type FindingStatus, STATUS_LABEL } from './findings.js';
import { type WordedLanguage, wordedLanguage } from './languages.js';
import { WORDS, fill, kindPair, needLine, plain, splitLabel, whereText } from './words.js';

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
      as_designed: 'कोई अंतर नहीं दिखा',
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
