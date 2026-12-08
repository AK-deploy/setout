// The words of the scoreboard page and of the text board, written once, in both languages.
// The page and the text command both read them from here, so the two cannot drift.
// Hindi on a line that ends "// new" is new: it is in no wording file and has not been read by a native reviewer.
// Pure code: no `node:` import.
import type { Pair } from '../../shared/words.js';

export const BOARD_WORDS = {
  title: { en: 'Same sealed cases, three builds.', hi: 'वही सील किए केस, तीन बिल्ड।' },
  rest: { en: 'The pictures are a 1:{scale} table model and pictures drawn by code. No real site.', hi: 'तस्वीरें 1:{scale} के टेबल मॉडल की हैं या कोड से बनी हैं। कोई असली साइट नहीं।' }, // new
  measure: { en: 'Measure', hi: 'माप' },
  notMeasured: { en: 'not measured yet', hi: 'अभी मापा नहीं गया' },
  couldNotBeAsked: { en: 'Could not be asked', hi: 'पूछा नहीं जा सका' }, // new
  notRun: { en: 'Not run', hi: 'चलाया नहीं गया' }, // new
  rowStillsWrong: { en: 'Table stills, wrong pad stated', hi: 'टेबल की फ़ोटो, ग़लत पैड बताया' }, // new
  rowStillsCannot: { en: 'Table stills, {cannot}', hi: 'टेबल की फ़ोटो, {cannot}' },
  rowStillsDistance: { en: 'Table stills, distance from the true spot', hi: 'टेबल की फ़ोटो, असली जगह से दूरी' }, // new
  rowRenderedWrong: { en: 'Rendered cases, wrong pad stated', hi: 'कोड से बने केस, ग़लत पैड बताया' }, // new
  rowRenderedCannot: { en: 'Rendered cases, {cannot}', hi: 'कोड से बने केस, {cannot}' },
  rowStructureWrong: { en: 'Structure, planted defects passed wrongly', hi: 'स्ट्रक्चर, डाली गई ख़ामियाँ ग़लत पास हुईं' }, // new
  rowStructureOthers: { en: 'Structure, the other planted defects', hi: 'स्ट्रक्चर, बाक़ी डाली गई ख़ामियाँ' }, // new
  rowStructureAlarms: { en: 'Structure, false alarms', hi: 'स्ट्रक्चर, ग़लत चेतावनियाँ' },
  rowStructureTime: { en: 'Structure, time and cost', hi: 'स्ट्रक्चर, समय और लागत' },
  rowPlatesPrinted: { en: 'Printed plates', hi: 'छपी प्लेट' }, // new
  rowPlatesHousehold: { en: 'Household plates', hi: 'घरेलू चीज़ों की प्लेट' }, // new
  countAnswered: { en: '{k} of {n} answered ({range})', hi: 'जवाब वाले {n} में से {k} ({range})' }, // new
  countCases: { en: '{k} of {n} cases ({range})', hi: '{n} केस में से {k} ({range})' },
  countPlanted: { en: '{k} of {n} planted defects ({range})', hi: 'डाली गई {n} ख़ामियों में से {k} ({range})' },
  countSound: { en: '{k} of {n} elements with no planted defect ({range})', hi: 'बिना डाली गई ख़ामी वाले {n} एलिमेंट में से {k} ({range})' },
  rangeBetween: { en: '{low}% to {high}%', hi: '{low}% से {high}%' }, // new
  rangeAtMost: { en: 'at most about {percent}%', hi: 'ज़्यादा से ज़्यादा लगभग {percent}%' },
  rangeNone: { en: 'no cases', hi: 'कोई केस नहीं' },
  distance: { en: 'Median {median} mm, 95th percentile {p95} mm, {n} answered', hi: 'माध्यिका {median} mm, 95वाँ पर्सेंटाइल {p95} mm, {n} जवाब' }, // new
  othersNotChecked: { en: '{n} not checked', hi: '{n} की जगह या साइज़ नहीं जाँचा गया' }, // new
  othersCaught: { en: '{n} caught', hi: '{n} पकड़ी गईं' },
  othersHanded: { en: '{n} handed to a person', hi: '{n} इंसान को सौंपी गईं' }, // new
  timeInside: { en: '{k} of {n} views inside {s} s', hi: '{n} दृश्यों में से {k}, {s} s के भीतर' }, // new
  plates: { en: 'Right {right}, wrong {wrong}, refused {refused}, no answer {noAnswer}, of {n}', hi: 'सही {right}, ग़लत {wrong}, पढ़ने से मना {refused}, जवाब नहीं {noAnswer}, कुल {n}' }, // new
  recordEach: { en: 'Round 1, view {view}, {date}: {k} of {n} planted defects passed wrongly, each at {c}.', hi: 'राउंड 1, दृश्य {view}, {date}: डाली गई {n} ख़ामियों में से {k} ग़लत पास हुईं, हर एक {c} पर।' },
  recordAt: { en: 'Round 1, view {view}, {date}: {k} of {n} planted defects passed wrongly, at {c}.', hi: 'राउंड 1, दृश्य {view}, {date}: डाली गई {n} ख़ामियों में से {k} ग़लत पास हुईं, {c} पर।' },
  model: { en: 'Model: {model}. Each model-scored case was run once.', hi: 'मॉडल: {model}। मॉडल से जाँचा गया हर केस एक बार चलाया गया।' }, // new
  structurePublic: { en: 'The structure pictures were public before the seal. For them, sealed means not run.', hi: 'स्ट्रक्चर की तस्वीरें सील से पहले सबके सामने थीं। उनके लिए सील का मतलब है कि वे चलाई नहीं गईं।' }, // new
  listed: { en: 'Broke, seen early or not run: {list}.', hi: 'टूटे, पहले देखे गए या नहीं चले: {list}।' }, // new
  listedNone: { en: 'none', hi: 'कोई नहीं' }, // new
  whyBroke: { en: 'broke', hi: 'टूटा' }, // new
  whySeenEarly: { en: 'seen early', hi: 'पहले देखा गया' }, // new
  whyNotRun: { en: 'not run', hi: 'नहीं चला' }, // new
  loose: { en: 'A small set bounds the true rate only loosely.', hi: 'छोटा सेट असली दर की सीमा ढीली ही बताता है।' },
  sealed: { en: 'Cases sealed {date}', hi: 'केस {date} को सील हुए' },
  hash: { en: 'SHA-256 {hash}', hi: 'SHA-256 {hash}' },
  unreadable: { en: 'A result file cannot be read: {name}.', hi: 'नतीजों की एक फ़ाइल पढ़ी नहीं जा सकी: {name}।' }, // new
  listedRun: { en: '{first} to {last}, {n} cases', hi: '{first} से {last}, {n} केस' }, // new
} as const satisfies Record<string, Pair>;
