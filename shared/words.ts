/**
 * The fixed vocabulary of the product, in English and Hindi, in one place. Each screen and the server say a word from here,
 * so the same thing is said the same way everywhere. The six outcome words, the severity sentences, the confidence line and the
 * second-look words are not here: shared/findings.ts and web/src/ui/status-words.ts state them once.
 * Hindi marked "new" has not been read by a native reviewer.
 */

import { isEquipmentKind, type ElementKind, type StructureKind } from './types.js';
import { BRAND } from './brand.js';

export type Lang = 'en' | 'hi';
export interface Pair {
  readonly en: string;
  readonly hi: string;
}
export type Vars = Readonly<Record<string, string | number>>;
export type UnitAnswer = 'right' | 'elsewhere' | 'noOrder' | 'cannotRead';

export const WORDS = {
  appName: { en: BRAND.name, hi: BRAND.name },
  language: { en: 'Language', hi: 'भाषा' },
  sample: { en: 'Sample data', hi: 'सैंपल डेटा' },
  need: { en: '{n} of {total} need a person', hi: '{total} में से {n} को इंसान देखे' },
  needOne: { en: '1 of {total} needs a person', hi: '{total} में से 1 को इंसान देखे' },
  rest: { en: '{n} show no difference. That is not a sign‑off.', hi: '{n} में कोई अंतर नहीं दिखा। यह मंज़ूरी नहीं है।' },
  restRepaired: { en: '{n} seen built. Position and size not checked. That is not a sign‑off.', hi: '{n} बने दिखे। जगह और साइज़ नहीं जाँचे गए। यह मंज़ूरी नहीं है।' },
  restRepairedShort: { en: '{n} seen built', hi: '{n} बने दिखे' },
  notAssessed: { en: '{n} not assessed', hi: '{n} जाँचे नहीं गए' },
  notAssessedWhy: { en: '{n} not assessed: the model did not answer {f} of {c} calls.', hi: '{n} जाँचे नहीं गए: मॉडल ने {c} में से {f} कॉल का जवाब नहीं दिया।' },
  startWorst: { en: 'Start with {n}, the worst', hi: '{n} से शुरू करें, सबसे गंभीर' },
  worstFirst: { en: 'Worst first, by severity', hi: 'सबसे गंभीर पहले' }, // new
  confidence: { en: 'Confidence', hi: 'भरोसा' },
  secondLook: { en: 'Second look', hi: 'दूसरी जाँच' },
  agree: { en: 'agree', hi: 'सहमत' },
  disagree: { en: 'disagree', hi: 'सहमत नहीं' },
  personAsk: { en: 'Confirm on site today, then tell the structural engineer or safety officer.', hi: 'आज साइट पर पुष्टि करें, फिर स्ट्रक्चरल इंजीनियर या सेफ्टी ऑफिसर को बताएँ।' },
  personAskMedium: { en: 'Confirm on site before the next trade starts.', hi: 'अगला काम शुरू होने से पहले साइट पर पुष्टि करें।' }, // new
  personAskCannot: { en: 'Check it on site, or photograph it from closer or another side and check again.', hi: 'साइट पर देखें, या पास से या दूसरी तरफ़ से फ़ोटो लेकर फिर से जाँचें।' },
  passSeen: { en: 'Seen built. Position and size not checked from this photo.', hi: 'बना हुआ दिखा। इस फ़ोटो से जगह और साइज़ नहीं जाँचे गए।' }, // new
  passOutline: { en: 'The outline is placed within about {cm} cm, so a smaller shift cannot be seen here even by eye.', hi: 'आउटलाइन लगभग {cm} cm के अंदर रखी गई है, इसलिए इससे छोटा खिसकाव यहाँ आँख से भी नहीं दिखेगा।' }, // new
  seenBuilt: { en: 'Seen built', hi: 'बना दिखा' },
  decidedBy: { en: 'Decided by:', hi: 'तय करने का आधार:' },
  confirm: { en: 'Confirm', hi: 'पुष्टि करें' },
  falseAlarm: { en: 'False alarm', hi: 'ग़लत चेतावनी' },
  falseAlarmSub: { en: 'off the day report', hi: 'रिपोर्ट से बाहर' },
  eitherUndone: { en: 'Either can be undone.', hi: 'दोनों बदले जा सकते हैं।' },
  nothingSent: { en: 'Nothing is sent until you send it.', hi: 'आपके भेजने तक कुछ नहीं जाता।' },
  undo: { en: 'Undo', hi: 'वापस लें' },
  saidModel: { en: '{model} saw:', hi: '{model} ने देखा:' },
  saidTable: { en: 'From the rule table:', hi: 'नियम तालिका से:' }, // new
  site: { en: 'Site', hi: 'साइट' },
  drawing: { en: 'Drawing', hi: 'ड्रॉइंग' },
  ringCaption: { en: 'Ring: where the drawing puts it, within about {cm} cm.', hi: 'घेरा: ड्रॉइंग इसे यहाँ रखती है, लगभग {cm} cm के अंदर।' }, // new
  check: { en: 'Check as-built', hi: 'निर्माण की जाँच करें' },
  checkAgain: { en: 'Check again', hi: 'फिर से जाँचें' },
  draftIssue: { en: 'Draft issue', hi: 'इश्यू का मसौदा' },
  sendWhatsApp: { en: 'Send on WhatsApp', hi: 'WhatsApp पर भेजें' },
  copy: { en: 'Copy', hi: 'कॉपी करें' },
  back: { en: 'Back', hi: 'वापस' },
  showDrawing: { en: 'Show the drawing', hi: 'ड्रॉइंग दिखाएँ' }, // new
  hideDrawing: { en: 'Hide the drawing', hi: 'ड्रॉइंग छिपाएँ' }, // new
  limitVisual: { en: 'Visual check, not a survey.', hi: 'यह देखकर की गई जाँच है, सर्वे नहीं।' },
  limitOutline: { en: 'Outlines within about {cm} cm at {m} m.', hi: '{m} m पर आउटलाइन लगभग {cm} cm के अंदर।' }, // new
  limitSim: { en: 'Simulated site, drawn by code, not a photo.', hi: 'बनावटी साइट, कोड से बनी, फ़ोटो नहीं।' },
  limitSimExact: { en: 'Outlines exact. On a photo: about {cm} cm at {m} m.', hi: 'यहाँ आउटलाइन सटीक हैं। फ़ोटो पर: {m} m पर लगभग {cm} cm।' }, // new
  ringCaptionSim: { en: 'Ring: where the drawing puts it. Exact in a simulated view.', hi: 'घेरा: ड्रॉइंग इसे यहाँ रखती है। बनावटी दृश्य में सटीक।' },
  simSite: { en: 'Simulated site', hi: 'बनावटी साइट' },
  evGroup: { en: 'Evidence: the site and the drawing, side by side', hi: 'सबूत: साइट और ड्रॉइंग, साथ-साथ' },
  evAltSite: { en: 'The site around {what}, ringed where the drawing puts it.', hi: '{what} के आसपास की साइट, घेरा वहाँ जहाँ ड्रॉइंग इसे रखती है।' },
  evAltSimSite: { en: 'The simulated site around {what}, ringed where the drawing puts it.', hi: '{what} के आसपास की बनावटी साइट, घेरा वहाँ जहाँ ड्रॉइंग इसे रखती है।' },
  evAltDrawing: { en: 'The drawing from the same spot, {what} ringed.', hi: 'उसी जगह से ड्रॉइंग, {what} पर घेरा।' },
  notAssessedStop: { en: '{n} not assessed.', hi: '{n} जाँचे नहीं गए।' },
  notAssessedCalls: { en: 'The model did not answer {f} of {c} calls.', hi: 'मॉडल ने {c} में से {f} बार जवाब नहीं दिया।' },
  notAssessedWhich: { en: 'The {n}, by element', hi: 'ये {n}, नाम के अनुसार' },
  limitCode: { en: 'Code {m} m away.', hi: 'कोड {m} m दूर।' }, // new
  limitRepaired: { en: 'Checks whether each element is there, not where or how big.', hi: 'हर एलिमेंट है या नहीं, यह जाँचता है; कहाँ या कितना बड़ा, यह नहीं।' },
  noModelHead: { en: 'No AI model is connected.', hi: 'कोई AI मॉडल नहीं जुड़ा है।' },
  noModelRest: { en: 'Nothing looked at this picture.', hi: 'इस तस्वीर को किसी ने नहीं देखा।' },
  offline: { en: 'No connection.', hi: 'कनेक्शन नहीं है।' }, // new
  scaleLen: { en: '{len} m at {at} m', hi: '{at} m पर {len} m' },
  scaleErr: { en: '{cm} cm', hi: '{cm} cm' },
  scaleAria: { en: 'Scale: this bar is {len} m at {at} m away. The small block is the {cm} cm the outlines may be off.', hi: 'पैमाना: {at} m दूर यह पट्टी {len} m है। छोटा टुकड़ा वह {cm} cm है जितनी आउटलाइन हट सकती है।' }, // new
  planAria: { en: 'Key plan: {grid}', hi: 'की-प्लान: {grid}' },
  stripAria: { en: 'The ones that need a person, worst first', hi: 'जिन्हें इंसान देखे, सबसे गंभीर पहले' }, // new
  chainShort: { en: '{n} short', hi: '{n} कम' }, // new
  chainOver: { en: '{n} over', hi: '{n} ज़्यादा' }, // new
  chainAria: { en: 'Dimension chain: {bays}', hi: 'नाप की कड़ी: {bays}' }, // new
  chainOverall: { en: 'overall {n}', hi: 'कुल {n}' }, // new
  noChecks: { en: 'No checks yet', hi: 'अभी कोई जाँच नहीं' },
  noChecksDo: { en: 'Make the first one on the virtual site.', hi: 'पहली जाँच वर्चुअल साइट पर करें।' },
  tryVirtualSite: { en: 'Try the virtual site', hi: 'वर्चुअल साइट आज़माएँ' },
  offlineWhat: { en: 'No connection. Nothing was sent.', hi: 'कनेक्शन नहीं है। कुछ नहीं भेजा गया।' },
  offlineDo: { en: 'Move to where there is signal.', hi: 'जहाँ सिग्नल हो वहाँ जाएँ।' },
  tryAgain: { en: 'Try again', hi: 'फिर कोशिश करें' },
  notFound: { en: 'Page not found', hi: 'पेज नहीं मिला' },
  notFoundDo: { en: 'The link may be old.', hi: 'लिंक पुराना हो सकता है।' },
  goToStart: { en: 'Go to the start', hi: 'शुरुआत पर जाएँ' },
  serverWhat: { en: 'The server cannot be reached', hi: 'सर्वर तक पहुँच नहीं हो रही' },
  serverDo: { en: 'Wait a minute. Nothing was sent.', hi: 'एक मिनट रुकें। कुछ नहीं भेजा गया।' },
  loading: { en: 'Loading', hi: 'लोड हो रहा है' },
} as const satisfies Record<string, Pair>;

export const UNIT_ANSWER = {
  right: { en: 'Right unit, right place', hi: 'सही यूनिट, सही जगह' },
  elsewhere: { en: 'Right model, planned elsewhere', hi: 'सही मॉडल, प्लान में दूसरी जगह' },
  noOrder: { en: 'On no order', hi: 'किसी ऑर्डर में नहीं' },
  cannotRead: { en: 'Cannot read the plate', hi: 'प्लेट पढ़ी नहीं जा सकी' },
} as const satisfies Record<UnitAnswer, Pair>;

export const KIND = {
  column: { en: 'Column', hi: 'कॉलम' },
  beam: { en: 'Beam', hi: 'बीम' },
  plinth_beam: { en: 'Plinth beam', hi: 'प्लिंथ बीम' },
  slab: { en: 'Slab bay', hi: 'स्लैब' },
  wall: { en: 'Brick wall', hi: 'ईंट की दीवार' },
  chajja: { en: 'Chajja over window', hi: 'खिड़की का छज्जा' },
  starter_bars: { en: 'Starter bars, column', hi: 'स्टार्टर बार, कॉलम' },
  guardrail: { en: 'Edge guardrail', hi: 'किनारे की रेलिंग' },
  scaffold: { en: 'Scaffold bay', hi: 'मचान' },
  props: { en: 'Props and shuttering, bay', hi: 'प्रॉप और शटरिंग' },
} as const satisfies Record<StructureKind, Pair>;

export const KIND_MANY = {
  column: { en: '{n} columns', hi: '{n} कॉलम' },
  beam: { en: '{n} beams', hi: '{n} बीम' },
  plinth_beam: { en: '{n} plinth beams', hi: '{n} प्लिंथ बीम' },
  slab: { en: '{n} slab bays', hi: '{n} स्लैब' },
  wall: { en: '{n} brick walls', hi: '{n} ईंट की दीवारें' },
  chajja: { en: '{n} chajjas', hi: '{n} छज्जे' },
  starter_bars: { en: '{n} sets of starter bars', hi: '{n} जगह स्टार्टर बार' },
  guardrail: { en: '{n} edge guardrails', hi: '{n} किनारे की रेलिंग' },
  scaffold: { en: '{n} scaffold bays', hi: '{n} मचान' },
  props: { en: '{n} sets of props and shuttering', hi: '{n} जगह प्रॉप और शटरिंग' },
} as const satisfies Record<StructureKind, Pair>;

export const KIND_ONE = {
  column: { en: '{n} column', hi: '{n} कॉलम' },
  beam: { en: '{n} beam', hi: '{n} बीम' },
  plinth_beam: { en: '{n} plinth beam', hi: '{n} प्लिंथ बीम' },
  slab: { en: '{n} slab bay', hi: '{n} स्लैब' },
  wall: { en: '{n} brick wall', hi: '{n} ईंट की दीवार' },
  chajja: { en: '{n} chajja', hi: '{n} छज्जा' },
  starter_bars: { en: '{n} set of starter bars', hi: '{n} जगह स्टार्टर बार' },
  guardrail: { en: '{n} edge guardrail', hi: '{n} किनारे की रेलिंग' },
  scaffold: { en: '{n} scaffold bay', hi: '{n} मचान' },
  props: { en: '{n} set of props and shuttering', hi: '{n} जगह प्रॉप और शटरिंग' },
} as const satisfies Record<StructureKind, Pair>;

export const WHERE = {
  'ground floor': { en: 'ground floor', hi: 'भूतल' },
  'first floor': { en: 'first floor', hi: 'पहली मंज़िल' },
  'second floor': { en: 'second floor', hi: 'दूसरी मंज़िल' },
  'third floor': { en: 'third floor', hi: 'तीसरी मंज़िल' },
  'first floor level': { en: 'first floor level', hi: 'पहली मंज़िल का लेवल' }, // new
  'second floor level': { en: 'second floor level', hi: 'दूसरी मंज़िल का लेवल' }, // new
  'above second floor': { en: 'above second floor', hi: 'दूसरी मंज़िल के ऊपर' }, // new
  'second floor slab': { en: 'second floor slab', hi: 'दूसरी मंज़िल का स्लैब' }, // new
  'left face': { en: 'left face', hi: 'बाईं तरफ़' }, // new
  'front, left corner': { en: 'front, left corner', hi: 'सामने, बायाँ कोना' },
  'front, right corner': { en: 'front, right corner', hi: 'सामने, दायाँ कोना' },
  'rear face': { en: 'rear face', hi: 'पीछे की ओर' },
  'neighbouring terrace': { en: 'neighbouring terrace', hi: 'पड़ोस की छत' },
  'Level 1 plant room': { en: 'Level 1 plant room', hi: 'लेवल 1 प्लांट रूम' },
  'Level 3 plant room': { en: 'Level 3 plant room', hi: 'लेवल 3 प्लांट रूम' },
  'Level 4 plant room': { en: 'Level 4 plant room', hi: 'लेवल 4 प्लांट रूम' },
} as const satisfies Record<string, Pair>;

/** Replace every `{name}` with its value. An unknown `{name}` stays as it is. */
export function fill(text: string, vars?: Vars): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => (Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : whole));
}

export function say(pair: Pair, lang: Lang, vars?: Vars): string {
  return fill(pair[lang], vars);
}

/** Remove the middle dots the stored data joins facts with. */
export function plain(text: string): string {
  return text.replace(/\s*·\s*/g, ' ');
}

/** Split an element label at its first " · ": "Column B3 · second floor" is what "Column B3", where "second floor". */
export function splitLabel(label: string): { what: string; where: string } {
  const at = label.indexOf(' · ');
  if (at < 0) return { what: label, where: '' };
  return { what: label.slice(0, at), where: label.slice(at + 3) };
}

/** The pair of a structural kind; undefined for equipment (pad, unit). The only way another file reads KIND by a kind taken from data. */
export function kindPair(kind: ElementKind): Pair | undefined {
  return isEquipmentKind(kind) ? undefined : KIND[kind];
}

/** The name of an element: Hindi swaps the leading kind word and keeps the grid reference in Latin; a bay reference never breaks at its hyphen. */
export function elementName(kind: ElementKind, what: string, lang: Lang): string {
  let name = what;
  if (lang === 'hi') {
    const pair = kindPair(kind);
    if (pair && name.startsWith(pair.en)) name = pair.hi + name.slice(pair.en.length);
  }
  return name.replace(/([A-Z]\d)-([A-Z]\d)/g, '$1‑$2');
}

/** The Hindi or English of a place phrase the data uses; a phrase that is not known stays as the data has it. */
export function whereText(where: string, lang: Lang): string {
  const known: Readonly<Record<string, Pair>> = WHERE;
  const pair = Object.prototype.hasOwnProperty.call(known, where) ? known[where] : undefined;
  return pair ? pair[lang] : where;
}

export function kindCount(kind: StructureKind, n: number, lang: Lang): string {
  return say(n === 1 ? KIND_ONE[kind] : KIND_MANY[kind], lang, { n });
}

export function needLine(n: number, total: number, lang: Lang): string {
  return say(n === 1 ? WORDS.needOne : WORDS.need, lang, { n, total });
}

/** Both languages filled, for a caller that says it with `t(...pairOf(x))`. */
export function pairOf(pair: Pair, vars?: Vars): readonly [string, string] {
  return [fill(pair.en, vars), fill(pair.hi, vars)];
}

export const LIMITS = {
  visual: pairOf(WORDS.limitVisual),
  outline: (cm: number, m: number) => pairOf(WORDS.limitOutline, { cm, m }),
  sim: pairOf(WORDS.limitSim),
  simExact: (cm: number, m: number) => pairOf(WORDS.limitSimExact, { cm, m }),
  code: (m: number) => pairOf(WORDS.limitCode, { m }),
};

/** Split after "." or "।" followed by white space, so a screen can put each sentence in its own span. */
export function sentences(text: string): string[] {
  return text.split(/(?<=[.।])\s+/).filter((s) => s.length > 0);
}
