/**
 * The words of the result screens, once. Every sentence that shared/words.ts, shared/findings.ts and status-words.ts do not
 * hold is one function here, so the phone and the wide screens say it the same way. Each takes `t` last (the `t` of useT) and
 * says its sentence in one t(en, hi) call; a sentence with a figure is a template literal on both sides.
 */
import type { CheckRun } from '../../../../shared/api';
import type { Defect } from '../../../../shared/demo';
import { confidenceBand, HANDOFF_REASON, handoffReasonKey, type Box, type Decision, type Finding } from '../../../../shared/findings';
import { needLine, WORDS, type Lang, type Pair, type Vars } from '../../../../shared/words';
import { CONFIDENCE_BAND_TEXT, HANDOFF_REASON_HI } from '../status-words';
import { clock, whenShort } from './format';
import { showsReason } from './model';

export type Say = (en: string, hi: string) => string;

/** The text of a sentence of the data and, when it is not the page's language, the mark that says so. */
export interface Worded {
  text: string;
  lang?: 'en';
}

type Count = number | string;

// The picture

export const byKindWords = (n: Count, t: Say) => t(`The ${n}, by kind`, `ये ${n}, किस्म के अनुसार`);

export function picAlt(view: string, n: number, t: Say): string {
  if (n === 0) return t(`The block seen from ${view}. Nothing is ringed.`, `${view} से ब्लॉक। किसी पर घेरा नहीं है।`);
  return t(`The block seen from ${view}. The ${n} that need a person are ringed and numbered.`, `${view} से ब्लॉक। जिन ${n} को इंसान देखे, उन पर घेरा और नंबर है।`);
}

export const noModelAlt = (view: string, t: Say) => t(`The block seen from ${view}, with the drawing on it.`, `${view} से ब्लॉक, उस पर ड्रॉइंग बनी है।`);

export const howToConnect = (t: Say) => t('How to connect a model', 'मॉडल कैसे जोड़ें');
export const savePicture = (t: Say) => t('Save picture', 'तस्वीर सेव करें');
export const checkAnother = (t: Say) => t('Check another view', 'दूसरा दृश्य जाँचें');

/** The band word and the model's number with two decimals: "high 0.96". */
export function shortConfidence(confidence: number, t: Say): string {
  const [en, hi] = CONFIDENCE_BAND_TEXT[confidenceBand(confidence)];
  const v = confidence.toFixed(2);
  return t(`${en} ${v}`, `${hi} ${v}`);
}

// The scorecard of a virtual-site check

export interface ScoreTally {
  /** The planted defects the check judged: caught, missed and not judged. */
  planted: number;
  caught: number;
  missed: number;
  /** Planted defects the check would not judge. */
  nj: number;
  /** Flags on elements that were built as drawn. */
  fa: number;
}

export function scoreLine(s: ScoreTally, t: Say): string {
  return t(
    `${s.planted} defects were planted in this view: ${s.caught} caught, ${s.missed} missed, ${s.nj} not judged, ${s.fa} false alarms.`,
    `इस दृश्य में ${s.planted} कमियाँ जानबूझकर रखी गईं: ${s.caught} पकड़ी गईं, ${s.missed} छूटीं, ${s.nj} तय नहीं हुईं, ${s.fa} ग़लत चेतावनी।`,
  );
}

export const missedWords = (n: Count, t: Say) => t(`${n} missed`, `${n} छूटीं`);
export const caughtWords = (n: Count, t: Say) => t(`${n} caught`, `${n} पकड़ी गईं`);
export const scoreHead = (t: Say) => t('Scorecard for this view', 'इस दृश्य का स्कोरकार्ड');

/** The five row labels of the scorecard table. */
export function scoreRows(t: Say) {
  return {
    planted: t('Defects planted in view', 'दृश्य में डाली गई कमियाँ'),
    caught: t('Caught', 'पकड़ी गईं'),
    missed: t('Missed', 'छूट गईं'),
    notJudged: t('Not judged', 'तय नहीं हुईं'),
    falseAlarms: t('False alarms', 'ग़लत चेतावनियाँ'),
  };
}

/** What a missed planted defect was passed at: the model's number with two decimals. */
export const passedAt = (confidence: number, t: Say) => t(`Passed at ${confidence.toFixed(2)}.`, `${confidence.toFixed(2)} पर पास हुई।`);

// Sources and the record

export const sourcesAndRecord = (t: Say) => t('Sources and record', 'स्रोत और रिकॉर्ड');

/** The labels of the sources list of one finding. `picture` is the photo's label for a check of the virtual site. */
export function sourceRowLabels(t: Say) {
  return {
    element: t('Element record', 'एलिमेंट रिकॉर्ड'),
    region: t('Photo region', 'फ़ोटो का हिस्सा'),
    photoSha: t('Photo SHA-256', 'फ़ोटो SHA-256'),
    picture: t('Picture, SHA-256', 'तस्वीर, SHA-256'),
    model: t('Model', 'मॉडल'),
    time: t('Time', 'समय'),
    cost: t('Cost of the check', 'जाँच की लागत'),
  };
}

export function regionWords(px: { x0: number; y0: number; x1: number; y1: number }, t: Say): string {
  return t(`${px.x0}, ${px.y0} to ${px.x1}, ${px.y1} px`, `${px.x0}, ${px.y0} से ${px.x1}, ${px.y1} px`);
}

/** The region as fractions of the picture, three decimals: "x 0.554 to 0.571, y 0.309 to 0.361". */
export function regionFractions(box: Readonly<Box>, t: Say): string {
  const [x0, y0, x1, y1] = box.map((v) => v.toFixed(3)) as [string, string, string, string];
  return t(`x ${x0} to ${x1}, y ${y0} to ${y1}`, `x ${x0} से ${x1}, y ${y0} से ${y1}`);
}

/** The labels of the record page of one finding. */
export function recordRowLabels(t: Say) {
  return {
    checkId: t('Check id', 'जाँच आईडी'),
    project: t('Project record, element', 'प्रोजेक्ट रिकॉर्ड, एलिमेंट'),
    grid: t('Grid reference', 'ग्रिड रेफ़रेंस'),
    fields: t('Schedule fields used', 'शेड्यूल के फ़ील्ड'),
    region: t('Photo region', 'फ़ोटो का हिस्सा'),
    photoSha: t('Photo SHA-256', 'फ़ोटो SHA-256'),
    picture: t('Picture, SHA-256', 'तस्वीर, SHA-256'),
    designSha: t('Design picture SHA-256', 'डिज़ाइन तस्वीर SHA-256'),
    model: t('Model', 'मॉडल'),
    calls: t('Model calls', 'मॉडल कॉल'),
    tokens: t('Tokens', 'टोकन'),
    time: t('Time', 'समय'),
    cost: t('Cost', 'ख़र्च'),
    appVersion: t('App version', 'ऐप संस्करण'),
    repairs: t('Repairs code made', 'कोड ने जो सुधारा'),
    placement: t('Placement', 'जगह का अनुमान'),
  };
}

export const noneWords = (t: Say) => t('None', 'कुछ नहीं');

export function placementWords(v: { mm: Count; d: Count; cm: Count; m: Count }, t: Say): string {
  return t(
    `One ${v.mm} mm code seen from ${v.d} m. Outlines about ${v.cm} cm off at ${v.m} m.`,
    `${v.d} m से दिखा एक ${v.mm} mm का कोड। ${v.m} m पर रेखाएँ लगभग ${v.cm} cm हट सकती हैं।`,
  );
}

export const sameFindingAsJson = (t: Say) => t('The same finding, as an agent receives it over MCP', 'यही फ़ाइंडिंग, जैसी एजेंट को MCP पर मिलती है');

const grouped = (n: Count) => (typeof n === 'number' ? n.toLocaleString('en-IN') : n);

/** Tokens in and out, a number grouped in the Indian way: "12,345 in, 678 out". */
export function tokensWords(i: Count, o: Count, t: Say): string {
  return t(`${grouped(i)} in, ${grouped(o)} out`, `${grouped(i)} अंदर, ${grouped(o)} बाहर`);
}

/** How a check was made, as the line under its picture. */
export function sourceWords(source: CheckRun['source'], t: Say): string {
  if (source === 'upload') return t('Uploaded photo', 'अपलोड की गई फ़ोटो');
  if (source === 'virtual') return t('Virtual site', 'बनावटी साइट');
  return t('Live camera', 'लाइव कैमरा');
}

/** How a check was made, as one word of a list row. */
export function madeWords(source: CheckRun['source'], t: Say): string {
  if (source === 'upload') return t('photo', 'फ़ोटो');
  if (source === 'virtual') return t('virtual site', 'बनावटी साइट');
  return t('live', 'लाइव');
}

// The finding

export const checkAgainFromHere = (t: Say) => t('Check again from here', 'यहाँ से फिर जाँचें');
export const confirmOnSite = (t: Say) => t('Confirm on site', 'साइट पर पुष्टि करें');
export const draftTheIssue = (t: Say) => t('Draft the issue', 'इश्यू ड्राफ़्ट करें');
export const nextWords = (n: Count, t: Say) => t(`Next: ${n}`, `अगला: ${n}`);
export const reportProblem = (t: Say) => t('Report a problem here', 'यहाँ समस्या बताएँ');
export const decisionNotSaved = (t: Say) => t('The decision could not be saved.', 'निर्णय सहेजा नहीं जा सका।');

function sameDay(iso: string, now: Date): boolean {
  const d = new Date(iso);
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
}

/**
 * The one decided line of the product. A confirmation says when: the clock on the day it was made, the day and month after.
 * A dismissal says what it did; the screen shows its time beside it. Never says who decided.
 */
export function decidedWords(decision: Pick<Decision, 'verdict' | 'at'>, t: Say, now: Date = new Date()): string {
  if (decision.verdict === 'dismissed') return t('False alarm, off the day report', 'ग़लत चेतावनी, रिपोर्ट से बाहर');
  const today = sameDay(decision.at, now);
  const en = today ? clock(decision.at) : whenShort(decision.at, 'en', now);
  const hi = today ? clock(decision.at) : whenShort(decision.at, 'hi', now);
  return t(`Confirmed ${en}`, `पुष्टि हुई, ${hi}`);
}

// The lists of checks

export const checksTitle = (t: Say) => t('Checks', 'जाँचें');

/** The eight column heads of the wide list of checks. */
export function checksColumns(t: Say): [string, string, string, string, string, string, string, string] {
  return [
    t('Sheet', 'शीट'),
    t('Time', 'समय'),
    t('How made', 'कैसे हुई'),
    t('Model', 'मॉडल'),
    t('Need a person', 'इंसान देखे'),
    t('Decided', 'तय हुए'),
    t('Time taken', 'लगा समय'),
    t('Cost', 'ख़र्च'),
  ];
}

export const ofWords = (n: Count, total: Count, t: Say) => t(`${n} of ${total}`, `${total} में से ${n}`);
export const openThisCheck = (t: Say) => t('Open this check', 'यह जाँच खोलें');

export function checksTop(n: number, m: number, t: Say): string {
  return t(
    `${n} check${n === 1 ? '' : 's'} on this phone. ${m} finding${m === 1 ? '' : 's'} still to decide.`,
    `इस फ़ोन पर ${n} जाँच। ${m} पर फ़ैसला बाकी।`,
  );
}

export const rowCount = (need: Count, done: Count, t: Say) => t(`${need} need a person, ${done} decided`, `${need} को इंसान देखे, ${done} पर फ़ैसला हुआ`);
export const noModelRow = (t: Say) => t('No model: nothing was checked.', 'मॉडल नहीं: कुछ जाँचा नहीं गया।');
export const thumbAlt = (sheet: string, t: Say) => t(`Picture from ${sheet}`, `${sheet} से तस्वीर`);
export const dayReport = (t: Say) => t('Day report', 'दिन की रिपोर्ट');
export const onlyThisBrowser = (t: Say) => t('Checks are visible only in the browser that made them.', 'जाँच सिर्फ़ उसी ब्राउज़र में दिखती है जिसने उसे बनाया।');
export const allChecks = (t: Say) => t('All checks', 'सभी जाँचें');

// What a virtual-site check did not cover

export function notCovered(n: number, t: Say): string {
  return t(
    `${n} more planted defect${n === 1 ? ' is' : 's are'} in view but outside what this check covered. Choose “Everything in view”, or the scope and floor ${n === 1 ? 'it is' : 'they are'} in.`,
    `${n} और गलतियाँ दिख रही हैं पर इस जाँच के दायरे से बाहर हैं। “दिख रहा सब कुछ” चुनें, या वह दायरा और मंज़िल जिसमें वे हैं।`,
  );
}

export function hiddenNote(n: number, t: Say): string {
  return t(
    `${n} element${n === 1 ? ' is' : 's are'} in view but mostly hidden behind others from this spot, so ${n === 1 ? 'it was' : 'they were'} not judged. Check ${n === 1 ? 'it' : 'them'} from a spot that shows ${n === 1 ? 'it' : 'them'}.`,
    `${n} हिस्से दिख तो रहे हैं पर इस जगह से ज़्यादातर दूसरे हिस्सों के पीछे छिपे हैं, इसलिए उन्हें नहीं परखा गया। उन्हें ऐसी जगह से जाँचें जहाँ से वे दिखें।`,
  );
}

export function leftOutNote(n: number, t: Say): string {
  return t(
    `${n} small or distant element${n === 1 ? '' : 's'} in view did not fit in this check. Move closer or narrow the scope to cover ${n === 1 ? 'it' : 'them'}.`,
    `दृश्य के ${n} छोटे या दूर के हिस्से इस जाँच में नहीं आ सके। उन्हें शामिल करने के लिए पास जाएँ या दायरा छोटा करें।`,
  );
}

// The fixed vocabulary, through one place

/** The line of the passes that need no one. The repaired build changes this one function. */
export const restWords = (n: Count, w: (pair: Pair, vars?: Vars) => string) => w(WORDS.rest, { n });

/** "3 of 12 need a person". The repaired build changes this one function. */
export const needWords = (n: number, total: number, lang: Lang) => needLine(n, total, lang);

// Sentences of the data, in Hindi where the wording files have it

/** The Hindi of the code table's sentences (the two reasons and the four standards of shared/severity.ts), keyed by the English. */
export const CODE_TABLE_HI: Readonly<Record<string, string>> = {
  'A column that is not there leaves the beams and slab above it without their support. Stop loading that bay until the structural engineer has seen it.':
    'जो कॉलम नहीं बना, उसके ऊपर के बीम और स्लैब बिना सहारे के रह जाते हैं। स्ट्रक्चरल इंजीनियर के देखने तक उस बे पर लोड न डालें।',
  'Starter bars are the connection to the next lift of the column.': 'स्टार्टर बार कॉलम की अगली लिफ़्ट से जोड़ हैं।',
  'IS 456:2000 (plain and reinforced concrete)': 'IS 456:2000 (सादा और रीइनफ़ोर्स्ड कंक्रीट)',
  'IS 13920:2016 (ductile detailing)': 'IS 13920:2016 (डक्टाइल डिटेलिंग)',
  'IS 456:2000 (laps and development length)': 'IS 456:2000 (लैप और डेवलपमेंट लेंथ)',
  'IS 13920:2016 (lap locations)': 'IS 13920:2016 (लैप की जगह)',
};

const own = (table: Readonly<Record<string, string>>, key: string): string | undefined => (Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined);

/** A sentence of the code table in the page's language; with no Hindi for it, the English marked lang="en". */
export function codeTableText(text: string, lang: Lang): Worded {
  if (lang === 'en') return { text };
  const hi = own(CODE_TABLE_HI, text);
  return hi === undefined ? { text, lang: 'en' } : { text: hi };
}

/** The Hindi of what happened to a planted defect, keyed by the element id. Three of the eleven have none. */
export const STORY_HI: Readonly<Record<string, string>> = {
  'COL-S2-B3': 'दूसरी मंज़िल का कॉलम B3 बाक़ी कॉलम के साथ नहीं ढला।',
  'GRD-S1-C1-C2': 'वर्किंग स्लैब पर किनारे की रेलिंग C1-C2 हटाई गई और वापस नहीं लगी।',
  'SLB-S1-B2': 'दूसरी मंज़िल के स्तर पर स्लैब B2-C3 की ढलाई छोड़ दी गई।',
  'CHJ-S0-C2-C3': 'सामने की खिड़की C2-C3 का छज्जा नहीं ढला।',
  'STB-S2-B3': 'B3 पर स्टार्टर बार नहीं, क्योंकि नीचे का कॉलम ढला ही नहीं।',
  'COL-S0-C2': 'भूतल का कॉलम C2 अपनी ग्रिड लाइन से 400 mm हटाकर रखा गया।',
  'BM-S1-C2-C3': 'दूसरी मंज़िल के स्तर पर सामने का बीम C2-C3 450 mm की जगह 230 mm गहरा ढला।',
  'COL-S1-A4': 'पहली मंज़िल का कॉलम A4 नीचे के कॉलम से 450 mm हटकर खड़ा है।',
};

export function storyText(defect: Pick<Defect, 'elementId' | 'story'>, lang: Lang): Worded {
  if (lang === 'en') return { text: defect.story };
  const hi = own(STORY_HI, defect.elementId);
  return hi === undefined ? { text: defect.story, lang: 'en' } : { text: hi };
}

/** The one-sentence reason a finding is handed to a person; none where the confidence and second-look lines already say it. */
export function reasonText(f: Pick<Finding, 'status' | 'confidence' | 'secondLook'>, lang: Lang): Worded | undefined {
  if (!showsReason(f)) return undefined;
  const key = handoffReasonKey(f);
  if (key === undefined) return undefined;
  const en = HANDOFF_REASON[key];
  if (lang === 'en') return { text: en };
  const hi = HANDOFF_REASON_HI[key];
  return hi === undefined ? { text: en, lang: 'en' } : { text: hi };
}
