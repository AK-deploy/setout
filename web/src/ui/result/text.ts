/**
 * The words of the result screens, once. Every sentence that shared/words.ts, shared/findings.ts and status-words.ts do not
 * hold is one function here, so the phone and the wide screens say it the same way. Each takes `t` last (the `t` of useT) and
 * says its sentence in one t(en, hi) call; a sentence with a figure is a template literal on both sides.
 */
import type { Defect } from '../../../../shared/demo';
import { HANDOFF_REASON, handoffReasonKey, type Box, type Decision, type Finding } from '../../../../shared/findings';
import type { Lang } from '../../../../shared/words';
import { HANDOFF_REASON_HI } from '../status-words';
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

export function picAlt(view: string, n: number, t: Say): string {
  if (n === 0) return t(`The block seen from ${view}. Nothing is ringed.`, `${view} से ब्लॉक। किसी पर घेरा नहीं है।`);
  return t(`The block seen from ${view}. The ${n} that need a person are ringed and numbered.`, `${view} से ब्लॉक। जिन ${n} को इंसान देखे, उन पर घेरा और नंबर है।`);
}

export const noModelAlt = (view: string, t: Say) => t(`The block seen from ${view}, with the drawing on it.`, `${view} से ब्लॉक, उस पर ड्रॉइंग बनी है।`);

export const savePicture = (t: Say) => t('Save picture', 'तस्वीर सेव करें');
export const checkAnother = (t: Say) => t('Check another view', 'दूसरा दृश्य जाँचें');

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
// Sources and the record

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

// The finding

export const confirmOnSite = (t: Say) => t('Confirm on site', 'साइट पर पुष्टि करें');
export const draftTheIssue = (t: Say) => t('Draft the issue', 'इश्यू ड्राफ़्ट करें');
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

// The pages of one check

export const dayReport = (t: Say) => t('Day report', 'दिन की रिपोर्ट');
export const onlyThisBrowser = (t: Say) => t('Checks are visible only in the browser that made them.', 'जाँच सिर्फ़ उसी ब्राउज़र में दिखती है जिसने उसे बनाया।');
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

// Sentences of the data, in Hindi where the wording files have it

/** The Hindi of the code table's sentences (every reason of shared/severity.ts, whole and its first sentence, and the four standards), keyed by the English. */
export const CODE_TABLE_HI: Readonly<Record<string, string>> = {
  'A column that is not there leaves the beams and slab above it without their support. Stop loading that bay until the structural engineer has seen it.':
    'जो कॉलम नहीं बना, उसके ऊपर के बीम और स्लैब बिना सहारे के रह जाते हैं। स्ट्रक्चरल इंजीनियर के देखने तक उस बे पर लोड न डालें।',
  'Edge protection keeps people from falling off the working slab.': 'किनारे की रेलिंग लोगों को काम वाली स्लैब से गिरने से बचाती है।',
  'Starter bars are the connection to the next lift of the column.': 'स्टार्टर बार कॉलम की अगली लिफ़्ट से जोड़ हैं।',
  'A column that is not there leaves the beams and slab above it without their support.': 'जो कॉलम नहीं बना, उसके ऊपर के बीम और स्लैब बिना सहारे के रह जाते हैं।',
  'A column off its grid line loads the footing and the beams off-centre, and the column above may not sit on it. The structural engineer must check it before the next lift.':
    'ग्रिड लाइन से हटा कॉलम फ़ुटिंग और बीम पर केंद्र से हटकर लोड डालता है, और ऊपर का कॉलम शायद उस पर न टिके। अगली लिफ़्ट से पहले स्ट्रक्चरल इंजीनियर को इसे जाँचना होगा।',
  'A column off its grid line loads the footing and the beams off-centre, and the column above may not sit on it.':
    'ग्रिड लाइन से हटा कॉलम फ़ुटिंग और बीम पर केंद्र से हटकर लोड डालता है, और ऊपर का कॉलम शायद उस पर न टिके।',
  'A column cast to a different size changes how much load it can carry.': 'अलग माप का ढाला कॉलम कितना लोड उठा सकता है, यह बदल देता है।',
  'Columns carry the building. Any doubt about one goes to the structural engineer.': 'कॉलम इमारत को उठाते हैं। किसी भी कॉलम पर शक हो तो स्ट्रक्चरल इंजीनियर को दिखाएँ।',
  'Columns carry the building.': 'कॉलम इमारत को उठाते हैं।',
  'A missing beam leaves the slab edge unsupported and breaks the frame.': 'बीम न हो तो स्लैब का किनारा बिना सहारे रह जाता है और फ़्रेम टूट जाता है।',
  'A beam off its line no longer frames into the column as designed.': 'लाइन से हटा बीम कॉलम से वैसे नहीं जुड़ता जैसा डिज़ाइन में है।',
  'Beam depth sets its strength and stiffness. A shallower beam carries less and deflects more.':
    'बीम की गहराई उसकी ताक़त और कड़ापन तय करती है। कम गहरा बीम कम उठाता है और ज़्यादा झुकता है।',
  'Beam depth sets its strength and stiffness.': 'बीम की गहराई उसकी ताक़त और कड़ापन तय करती है।',
  'Beams carry the slab to the columns. Have the structural engineer check any deviation.':
    'बीम स्लैब का भार कॉलम तक पहुँचाते हैं। कोई भी फ़र्क़ हो तो स्ट्रक्चरल इंजीनियर से जँचवाएँ।',
  'Beams carry the slab to the columns.': 'बीम स्लैब का भार कॉलम तक पहुँचाते हैं।',
  'Plinth beams tie the columns together at ground level and carry the ground-floor walls.':
    'प्लिंथ बीम भूतल पर कॉलमों को आपस में बाँधते हैं और भूतल की दीवारों का भार उठाते हैं।',
  'Plinth beams tie the columns together and carry the walls above them.': 'प्लिंथ बीम कॉलमों को आपस में बाँधते हैं और उनके ऊपर की दीवारों का भार उठाते हैं।',
  'An uncast bay is a floor opening people can fall through, and a cold joint when it is cast later. Barricade it now.':
    'जो बे ढला नहीं, वह फ़र्श में खुला छेद है जिसमें लोग गिर सकते हैं, और बाद में ढालने पर कोल्ड जॉइंट बनता है। उसे अभी घेर दें।',
  'An uncast bay is a floor opening people can fall through, and a cold joint when it is cast later.':
    'जो बे ढला नहीं, वह फ़र्श में खुला छेद है जिसमें लोग गिर सकते हैं, और बाद में ढालने पर कोल्ड जॉइंट बनता है।',
  'Slab thickness and level set its strength and the finished floor level.': 'स्लैब की मोटाई और लेवल उसकी ताक़त और तैयार फ़र्श का लेवल तय करते हैं।',
  'The slab is the working floor. Deviations affect both strength and safety on that level.':
    'स्लैब काम का फ़र्श है। फ़र्क़ का असर उस मंज़िल की ताक़त और सुरक्षा दोनों पर पड़ता है।',
  'The slab is the working floor.': 'स्लैब काम का फ़र्श है।',
  'Without starter bars of the right length, the next lift of the column cannot be lapped to this one.':
    'सही लंबाई के स्टार्टर बार के बिना कॉलम की अगली लिफ़्ट इससे लैप नहीं हो सकती।',
  'Starter bars that are too short or bent out of line weaken the column joint above.': 'बहुत छोटे या टेढ़े स्टार्टर बार ऊपर के कॉलम का जोड़ कमज़ोर करते हैं।',
  'An open slab edge with no guardrail is a fall from height. Stop work near that edge until it is protected.':
    'जिस खुले स्लैब किनारे पर रेलिंग नहीं, वहाँ से ऊँचाई से गिरने का ख़तरा है। किनारा सुरक्षित होने तक वहाँ काम रोकें।',
  'An open slab edge with no guardrail is a fall from height.': 'जिस खुले स्लैब किनारे पर रेलिंग नहीं, वहाँ से ऊँचाई से गिरने का ख़तरा है।',
  'A guardrail without a mid rail or toe board lets people and material through.': 'बिना बीच की रेल या टो बोर्ड वाली रेलिंग से लोग और सामान निकल सकते हैं।',
  'Work on this face needs a safe access scaffold. Do not work from ladders or the slab edge in its place.':
    'इस तरफ़ के काम के लिए सुरक्षित स्कैफ़ोल्ड चाहिए। उसकी जगह सीढ़ी या स्लैब के किनारे से काम न करें।',
  'Work on this face needs a safe access scaffold.': 'इस तरफ़ के काम के लिए सुरक्षित स्कैफ़ोल्ड चाहिए।',
  'A scaffold with missing platforms, ties or bracing can fail under the people on it.': 'प्लेटफ़ॉर्म, टाई या ब्रेसिंग कम हों तो स्कैफ़ोल्ड उस पर खड़े लोगों के नीचे टूट सकता है।',
  'People work at height from this scaffold. It must be complete and tied to the structure.':
    'लोग इसी स्कैफ़ोल्ड से ऊँचाई पर काम करते हैं। यह पूरा और इमारत से बँधा होना चाहिए।',
  'People work at height from this scaffold.': 'लोग इसी स्कैफ़ोल्ड से ऊँचाई पर काम करते हैं।',
  'Without props under it, shuttering cannot take the weight of wet concrete. Do not pour.':
    'नीचे प्रॉप न हों तो शटरिंग गीले कंक्रीट का वज़न नहीं उठा सकती। ढलाई न करें।',
  'Without props under it, shuttering cannot take the weight of wet concrete.': 'नीचे प्रॉप न हों तो शटरिंग गीले कंक्रीट का वज़न नहीं उठा सकती।',
  'Props that are spaced too far apart or left unbraced can buckle during the pour.': 'बहुत दूर-दूर रखे या बिना ब्रेसिंग के प्रॉप ढलाई के दौरान मुड़ सकते हैं।',
  'Props and shuttering hold the wet concrete until it can carry itself.': 'प्रॉप और शटरिंग गीले कंक्रीट को तब तक थामते हैं जब तक वह अपना वज़न ख़ुद न उठा ले।',
  'This panel is on the programme as built. Services, plaster and windows that follow it are held up.':
    'यह पैनल प्रोग्राम में बना हुआ दिखाया गया है। इसके बाद के सर्विस, प्लास्टर और खिड़कियों का काम रुका है।',
  'This panel is on the programme as built.': 'यह पैनल प्रोग्राम में बना हुआ दिखाया गया है।',
  'An opening in the wrong place or of the wrong size means breaking and rebuilding the brickwork.':
    'खुला हिस्सा ग़लत जगह या ग़लत माप का हो तो चिनाई तोड़कर दोबारा बनानी पड़ती है।',
  'Brick infill sets the openings for doors, windows and services.': 'ईंट की भराई दरवाज़ों, खिड़कियों और सर्विस के खुले हिस्से तय करती है।',
  'A chajja is a cantilever cast with the lintel. Adding it later needs bars drilled and grouted in.':
    'छज्जा लिंटल के साथ ढला हुआ कैंटिलीवर है। उसे बाद में जोड़ने के लिए बार ड्रिल करके ग्राउट करने पड़ते हैं।',
  'A chajja is a cantilever cast with the lintel.': 'छज्जा लिंटल के साथ ढला हुआ कैंटिलीवर है।',
  'The chajja keeps rain and sun off the window below it.': 'छज्जा नीचे की खिड़की को बारिश और धूप से बचाता है।',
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
