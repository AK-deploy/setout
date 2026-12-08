/**
 * The words of the capture screens (the live camera, the wait, a check that did not give a result, the photo page, the virtual site
 * and its scorecard), in English and Hindi, in one file. The fixed vocabulary stays in shared/words.ts and is imported, not restated.
 * Each pair is a two-string array, English then Hindi, so the copy lint reads it. A sentence that exists in English only (the
 * server's, the model provider's, the data's) is a `{ en }` line and the screen marks it lang="en" until the owner supplies the Hindi.
 * No React and no three here.
 */

import { fill, pairOf, sentences, splitLabel, whereText, WORDS, type Lang, type Vars } from '../../../../shared/words';
import { storeyName, type Anchor } from '../../../../shared/types';
import type { Scope } from '../../../../shared/check/marks';
import type { CameraRefusal, CheckProblem } from '../../check/problem';

/** English, then Hindi. */
export type P = readonly [string, string];

/*
 * Where each pair comes from. The live, wait, refused and upload words are words-capture.js. The scorecard words are words-result.js
 * (scoreLine, nMissed, nCaught) and words-wide.js (scoreHead to passedAt). waitSecond is truth-fixes item 8, oneMeasured truth-fixes
 * item 5 and willNotLook truth-fixes item 12. Every other pair is said by Live.tsx, CheckControls.tsx or VirtualSite.tsx today, a long
 * one cut at its full stop into what happened and what to do. Three present Hindi sentences (demoHere, no3d, siteAria) and siteTitle
 * name the virtual site as the fixed vocabulary does (WORDS.tryVirtualSite, WORDS.limitSim), not "नक़ली साइट". Two Hindi sentences are
 * proposed and unreviewed: stopped and mayFinish (their English is implementation-map.md, "Stop a check").
 */
export const CAP = {
  stand: ['Stand about 1 m from the sheet and point at its code.', 'शीट से लगभग 1 m दूर खड़े हों और फ़ोन उसके कोड की ओर करें।'],
  standDesk: ['Lay the printed desk sheet flat on a table. The building stands on it at 1:100.', 'छपी हुई डेस्क शीट को मेज़ पर सपाट रखें। इमारत उस पर 1:100 में खड़ी दिखेगी।'],
  firstTime: ['First time on this phone: look at the code from the left, then from the right, so the camera can be measured.', 'इस फ़ोन पर पहली बार: कोड को पहले बाईं ओर से, फिर दाईं ओर से देखें, ताकि कैमरे का नाप लिया जा सके।'],
  start: ['Start camera', 'कैमरा शुरू करें'],
  starting: ['Starting…', 'शुरू हो रहा है…'],
  photoInstead: ['Check a photo instead', 'इसकी जगह फ़ोटो जाँचें'],
  printSheet: ['Print this sheet', 'यह शीट छापें'],
  measureAgain: ['Measure the camera again', 'कैमरे का नाप दोबारा लें'],
  demoHere: ['The demo block is not built where you are standing, so a check here will find everything “not built”. To see a real check, use the virtual site.', 'डेमो ब्लॉक वहाँ बना नहीं है जहाँ आप खड़े हैं, इसलिए यहाँ की जाँच में सब कुछ “नहीं बना” आएगा। असली जाँच देखने के लिए वर्चुअल साइट इस्तेमाल करें।'],
  laptopHead: ['On a laptop?', 'लैपटॉप पर हैं?'],
  laptopDo: ['Scan this with your phone’s camera to open the same view there. The camera view never leaves the phone; only the one frame you send for a check is uploaded.', 'यही दृश्य फ़ोन पर खोलने के लिए इसे फ़ोन के कैमरे से स्कैन करें। कैमरा दृश्य फ़ोन से बाहर नहीं जाता; सिर्फ़ जाँच के लिए भेजा गया एक फ़्रेम अपलोड होता है।'],
  qrLabel: ['QR code of this page', 'इस पेज का QR कोड'],
  noSheet: ['This project has no sheet called {id}.', 'इस प्रोजेक्ट में {id} नाम की कोई शीट नहीं है।'],
  seeSheets: ['See its sheets', 'इसकी शीट देखें'],
  willNotLook: ['A check will not look at the picture.', 'जाँच में तस्वीर को कोई नहीं देखेगा।'],
  camNotAllowed: ['The camera was not allowed.', 'कैमरे की अनुमति नहीं मिली।'],
  camNotAllowedDo: ['Allow it in the browser’s site settings, then try again.', 'ब्राउज़र की साइट सेटिंग में अनुमति दें, फिर दोबारा कोशिश करें।'],
  camNone: ['No camera was found on this device.', 'इस डिवाइस में कोई कैमरा नहीं मिला।'],
  camUnsupported: ['This browser cannot use the camera.', 'यह ब्राउज़र कैमरा इस्तेमाल नहीं कर सकता।'],
  camUnsupportedDo: ['Open the page in Chrome or Safari, over https.', 'पेज को Chrome या Safari में, https पर खोलें।'],
  camFailed: ['The camera could not be started.', 'कैमरा शुरू नहीं हो सका।'],
  search: ['Point at the sheet’s code', 'फ़ोन शीट के कोड की ओर करें'],
  locked: ['Locked', 'लॉक'],
  held: ['Held by sensors, {s} s', 'सेंसर पर टिका है, {s} s'],
  turn: ['Turn, do not walk.', 'घूमें, चलें नहीं।'],
  lost: ['Lost. Point back at the sheet’s code.', 'कोड छूट गया। फ़ोन फिर शीट के कोड की ओर करें।'],
  lockFirst: ['Lock first', 'पहले लॉक करें'],
  wrongCode: ['That code belongs to another sheet. This view is for {id}.', 'वह कोड किसी और शीट का है। यह दृश्य {id} के लिए है।'],
  stop: ['Stop camera', 'कैमरा बंद करें'],
  change: ['Change', 'बदलें'],
  done: ['Done', 'हो गया'],
  cameraAlt: ['The camera picture from {view}.', '{view} से कैमरे की तस्वीर।'],
  cameraAltDesign: ['The camera picture from {view}, with the design drawn on it.', '{view} से कैमरे की तस्वीर, उस पर डिज़ाइन बना है।'],
  whatToCheck: ['What to check', 'क्या जाँचना है'],
  floor: ['Floor', 'मंज़िल'],
  allFloors: ['all floors', 'सभी मंज़िलें'],
  allFloorsOption: ['All floors', 'सभी मंज़िलें'],
  scopeAuto: ['Everything in view', 'जो दिख रहा है वह सब'],
  scopeStructure: ['Structure', 'ढाँचा (कॉलम, बीम, स्लैब)'],
  scopeSafety: ['Safety and temporary works', 'सुरक्षा और अस्थायी काम'],
  scopeMasonry: ['Brickwork and chajjas', 'ईंट का काम और छज्जे'],
  waitWhat: ['Checking {n} elements, each on its own close-up.', '{n} एलिमेंट की जाँच हो रही है, हर एक अपने क्लोज़-अप पर।'],
  waitSecond: ['It looks a second time at what it flags, up to 16 in one check.', 'जिन पर चेतावनी आए उन्हें दोबारा देखा जाता है, एक जाँच में 16 तक।'],
  seconds: ['{s} s', '{s} s'],
  range: ['Checks have taken {a} to {b} s.', 'जाँचों में {a} से {b} s लगे हैं।'],
  oneMeasured: ['One measured check of a full view took 96 s.', 'पूरे दृश्य की एक नापी गई जाँच में 96 सेकंड लगे।'],
  stopWaiting: ['Stop waiting', 'इंतज़ार बंद करें'],
  running: ['Check running', 'जाँच चल रही है'],
  stopped: ['Stopped waiting.', 'इंतज़ार बंद किया।'], // proposed
  mayFinish: ['The check may still finish and appear in Checks.', 'जाँच फिर भी पूरी होकर “जाँचें” में दिख सकती है।'], // proposed
  notLocked: ['The model is not locked on the code.', 'मॉडल कोड पर लॉक नहीं है।'],
  notLockedDo: ['Point at the code until it says “Locked”, then check.', '“लॉक” आने तक कोड की ओर रखें, फिर जाँचें।'],
  nothing: ['Nothing in this scope is in view.', 'इस दायरे का कुछ भी नहीं दिख रहा।'],
  nothingDo: ['Turn towards the work, or choose another scope or floor.', 'काम की ओर घूमें, या दूसरा दायरा या मंज़िल चुनें।'],
  nothingSite: ['Nothing in this scope is in view from here.', 'इस दायरे का कुछ भी यहाँ से नहीं दिख रहा।'],
  nothingSiteDo: ['Turn towards the building, or choose another scope or floor.', 'इमारत की ओर घूमें, या दूसरा दायरा या मंज़िल चुनें।'],
  failed: ['The check failed.', 'जाँच विफल रही।'],
  checks: ['Checks', 'जाँचें'],
  refusedHead: ['No QR sheet was found in this photo.', 'इस फ़ोटो में कोई QR शीट नहीं मिली।'],
  refusedDo: ['Take it again with the sheet fully in view, in focus.', 'शीट को पूरा और फ़ोकस में रखकर फ़ोटो दोबारा लें।'],
  takeAnother: ['Take another', 'दूसरी फ़ोटो लें'],
  seeExample: ['See an example', 'उदाहरण देखें'],
  uploadHead: ['Check a photo', 'फ़ोटो जाँचें'],
  uploadMust: ['The photo must show one of this project’s sheets.', 'फ़ोटो में इस प्रोजेक्ट की कोई एक शीट दिखनी चाहिए।'],
  choose: ['Choose a photo', 'फ़ोटो चुनें'],
  samples: ['Or use a sample view', 'या कोई सैंपल व्यू लें'],
  checkThis: ['Check this photo', 'यह फ़ोटो जाँचें'],
  siteTitle: ['Virtual site', 'वर्चुअल साइट'],
  siteIntro: ['This is the block as it was put up, with defects planted on purpose.', 'यह ब्लॉक वैसा है जैसा बनाया गया, जिसमें जान-बूझकर कुछ गलतियाँ रखी गई हैं।'],
  whereToStand: ['Where to stand', 'कहाँ खड़े हों'],
  dragHint: ['Drag to look around', 'देखने के लिए खींचें'],
  siteAria: ['Simulated site. Drag, or use the arrow keys, to look around.', 'बनावटी साइट। देखने के लिए खींचें या तीर कुंजियाँ दबाएँ।'],
  savePhoto: ['Save this view as a photo', 'इस दृश्य को फ़ोटो के रूप में सहेजें'],
  no3d: ['This browser cannot show 3D graphics, so the virtual site cannot run here.', 'यह ब्राउज़र 3D नहीं दिखा सकता, इसलिए वर्चुअल साइट यहाँ नहीं चलेगी।'],
  hiddenNote: ['{n} elements are in view but mostly hidden behind others from this spot, so they were not judged. Check them from a spot that shows them.', '{n} हिस्से दिख तो रहे हैं पर इस जगह से ज़्यादातर दूसरे हिस्सों के पीछे छिपे हैं, इसलिए उन्हें नहीं परखा गया। उन्हें ऐसी जगह से जाँचें जहाँ से वे दिखें।'],
  leftOutNote: ['{n} small or distant elements in view did not fit in this check. Move closer or narrow the scope to cover them.', 'दृश्य के {n} छोटे या दूर के हिस्से इस जाँच में नहीं आ सके। उन्हें शामिल करने के लिए पास जाएँ या दायरा छोटा करें।'],
  notMarkedOne: ['{n} more planted defect is in view but outside what this check covered. Choose “{all}”, or the scope and floor it is in.', '{n} और गलतियाँ दिख रही हैं पर इस जाँच के दायरे से बाहर हैं। “{all}” चुनें, या वह दायरा और मंज़िल जिसमें वे हैं।'],
  notMarkedMany: ['{n} more planted defects are in view but outside what this check covered. Choose “{all}”, or the scope and floor they are in.', '{n} और गलतियाँ दिख रही हैं पर इस जाँच के दायरे से बाहर हैं। “{all}” चुनें, या वह दायरा और मंज़िल जिसमें वे हैं।'],
  backToSite: ['Back to the site, to look around', 'साइट पर वापस, चारों ओर देखने के लिए'],
  scoreLine: ['{planted} defects were planted in this view: {caught} caught, {missed} missed, {nj} not judged, {fa} false alarms.', 'इस दृश्य में {planted} कमियाँ जानबूझकर रखी गईं: {caught} पकड़ी गईं, {missed} छूटीं, {nj} तय नहीं हुईं, {fa} ग़लत चेतावनी।'],
  nMissed: ['{n} missed', '{n} छूटीं'],
  nCaught: ['{n} caught', '{n} पकड़ी गईं'],
  scoreHead: ['Scorecard for this view', 'इस दृश्य का स्कोरकार्ड'],
  scorePlanted: ['Defects planted in view', 'दृश्य में डाली गई कमियाँ'],
  scoreCaught: ['Caught', 'पकड़ी गईं'],
  scoreMissed: ['Missed', 'छूट गईं'],
  scoreNotJudged: ['Not judged', 'तय नहीं हुईं'],
  scoreFalse: ['False alarms', 'ग़लत चेतावनियाँ'],
  passedAt: ['Passed at {v}.', '{v} पर पास हुई।'],
} as const satisfies Record<string, P>;

/** Where a sheet is fixed, keyed by the data's own English phrase (words-capture.js fixed.P1). */
export const FIXED: readonly P[] = [
  ['On a stand at the site gate, 1.3 m above the ground', 'साइट गेट पर स्टैंड पर, ज़मीन से 1.3 m ऊपर'],
];

/** What happened to a planted defect, by element id (words-result.js story.*). The English is the story in shared/demo.ts. */
export const STORY: Readonly<Record<string, P>> = {
  'COL-S2-B3': ['Second-floor column B3 was not cast with the others.', 'दूसरी मंज़िल का कॉलम B3 बाक़ी कॉलम के साथ नहीं ढला।'],
  'GRD-S1-C1-C2': ['Edge guardrail C1-C2 on the working slab was taken down and not put back.', 'वर्किंग स्लैब पर किनारे की रेलिंग C1-C2 हटाई गई और वापस नहीं लगी।'],
  'SLB-S1-B2': ['Slab bay B2-C3 at second-floor level was left out of the pour.', 'दूसरी मंज़िल के स्तर पर स्लैब B2-C3 की ढलाई छोड़ दी गई।'],
  'CHJ-S0-C2-C3': ['The chajja over the front window C2-C3 was not cast.', 'सामने की खिड़की C2-C3 का छज्जा नहीं ढला।'],
  'STB-S2-B3': ['No starter bars at B3, because the column under them was never cast.', 'B3 पर स्टार्टर बार नहीं, क्योंकि नीचे का कॉलम ढला ही नहीं।'],
  'COL-S0-C2': ['Ground-floor column C2 was set out 400 mm off its grid line.', 'भूतल का कॉलम C2 अपनी ग्रिड लाइन से 400 mm हटाकर रखा गया।'],
  'BM-S1-C2-C3': ['Front beam C2-C3 at second-floor level was cast 230 mm deep, not 450 mm.', 'दूसरी मंज़िल के स्तर पर सामने का बीम C2-C3 450 mm की जगह 230 mm गहरा ढला।'],
  'COL-S1-A4': ['First-floor column A4 stands 450 mm off the column below it.', 'पहली मंज़िल का कॉलम A4 नीचे के कॉलम से 450 mm हटकर खड़ा है।'],
};

/** English only today. */
export const CAMERA_NO_PICTURE = 'The camera gave no picture.';
const CANNOT_ENCODE = 'This browser could not encode the picture.';

/** The screen's `t`: the English or the Hindi, by the language the person chose. */
export type T = (en: string, hi: string) => string;

/** Say a pair in the person's language. */
export function tell(t: T, p: P, vars?: Vars): string {
  return t(fill(p[0], vars), fill(p[1], vars));
}

/** A line of a screen. The second form is a sentence that exists in English only; the screen marks it lang="en". */
export type Line = { pair: P; vars?: Vars } | { en: string };

const say = (pair: P, vars?: Vars): Line => (vars ? { pair, vars } : { pair });

// Sheets

/** "P1 · front, left corner" is what "P1" and where "front, left corner" (or "सामने, बायाँ कोना"). */
export function sheetParts(anchor: Pick<Anchor, 'label'>, lang: Lang): { what: string; where: string } {
  const { what, where } = splitLabel(anchor.label);
  return { what, where: whereText(where, lang) };
}

/** The header's place line: "P1 front, left corner". */
export function sheetLine(anchor: Pick<Anchor, 'label'>, lang: Lang): string {
  const { what, where } = sheetParts(anchor, lang);
  return `${what} ${where}`.trim();
}

/** Where a sheet is fixed: the data's phrase in English, the Hindi of FIXED in Hindi, else the data's phrase marked as English. */
export function fixedLine(where: string, lang: Lang): { text: string; lang?: 'en' } {
  if (lang === 'en') return { text: where };
  const found = FIXED.find((p) => p[0] === where);
  return found ? { text: found[1] } : { text: where, lang: 'en' };
}

/** What happened to a planted defect: the English is always the data's story. */
export function storyLine(defect: { elementId: string; story: string }, lang: Lang): { text: string; lang?: 'en' } {
  if (lang === 'en') return { text: defect.story };
  const found = Object.prototype.hasOwnProperty.call(STORY, defect.elementId) ? STORY[defect.elementId] : undefined;
  return found ? { text: found[1] } : { text: defect.story, lang: 'en' };
}

// Scope

const SCOPE_WORDS: Record<string, P> = {
  auto: CAP.scopeAuto,
  structure: CAP.scopeStructure,
  safety: CAP.scopeSafety,
  masonry: CAP.scopeMasonry,
};

/** The name of a scope. A scope with no words is an error: a new scope gets its words, not an English label inside a Hindi screen. */
export function scopeName(scope: Scope, t: T): string {
  const pair = Object.prototype.hasOwnProperty.call(SCOPE_WORDS, scope.id) ? SCOPE_WORDS[scope.id] : undefined;
  if (!pair) throw new Error('No words for the scope ' + scope.id);
  return tell(t, pair);
}

/** "all floors" or the floor as the data names it, in the person's language. */
export function floorName(storey: number | 'all', lang: Lang, t: T): string {
  return storey === 'all' ? tell(t, CAP.allFloors) : whereText(storeyName(storey), lang);
}

/** "Everything in view, all floors". */
export function scopeLine(scope: Scope, storey: number | 'all', lang: Lang, t: T): string {
  return `${scopeName(scope, t)}, ${floorName(storey, lang, t)}`;
}

// Problems

/** Why the camera would not give a picture: what happened, and what to do when there is something to do. */
export function cameraWords(r: CameraRefusal): { head: Line; todo?: Line } {
  switch (r) {
    case 'not_allowed':
      return { head: say(CAP.camNotAllowed), todo: say(CAP.camNotAllowedDo) };
    case 'no_camera':
      return { head: say(CAP.camNone) };
    case 'unsupported':
      return { head: say(CAP.camUnsupported), todo: say(CAP.camUnsupportedDo) };
    case 'no_picture':
      return { head: { en: CAMERA_NO_PICTURE } };
    case 'failed':
      return { head: say(CAP.camFailed) };
  }
}

/** The server's own sentences, cut at their full stops: the first is what happened, the rest what to do. English only. */
function serverSentences(message: string): { head: Line; todo: Line[] } {
  const [first, ...rest] = sentences(message);
  return { head: { en: first ?? message }, todo: rest.map((en): Line => ({ en })) };
}

/** What a check that gave no result says, and what to do. `at` is the screen it happened on. */
export function problemWords(p: CheckProblem, at: 'live' | 'site' | 'photo'): { head: Line; todo: Line[] } {
  switch (p.kind) {
    case 'unsent':
      if (p.reason === 'not_locked') return { head: say(CAP.notLocked), todo: [say(CAP.notLockedDo)] };
      if (p.reason === 'nothing_in_view') {
        return at === 'site' ? { head: say(CAP.nothingSite), todo: [say(CAP.nothingSiteDo)] } : { head: say(CAP.nothing), todo: [say(CAP.nothingDo)] };
      }
      return { head: { en: CANNOT_ENCODE }, todo: [] };
    case 'stopped':
      return { head: say(CAP.stopped), todo: [say(CAP.mayFinish)] };
    case 'lost':
      return { head: { pair: pairOf(WORDS.offline) }, todo: [say(CAP.mayFinish), { pair: pairOf(WORDS.offlineDo) }] };
    case 'refused':
      // The one refusal the design words in both languages.
      if (p.code === 'no_code') return { head: say(CAP.refusedHead), todo: [say(CAP.refusedDo)] };
      return serverSentences(p.message);
    case 'limit':
    case 'model':
    case 'server':
      return serverSentences(p.message);
    case 'failed':
      return { head: say(CAP.failed), todo: p.message ? [{ en: p.message }] : [] };
  }
}

/** The main button of a problem: check again, take another photo, or go back. */
export function problemMain(p: CheckProblem, at: 'live' | 'site' | 'photo'): 'again' | 'another' | 'back' {
  switch (p.kind) {
    case 'refused':
      return at === 'photo' ? 'another' : 'back';
    case 'limit':
    case 'model':
    case 'server':
      return 'back';
    case 'unsent':
    case 'stopped':
    case 'lost':
    case 'failed':
      return 'again';
  }
}

/** A problem after which the check may still finish and appear in Checks. */
export function showsChecks(p: CheckProblem): boolean {
  return p.kind === 'stopped' || p.kind === 'lost';
}

// The wait

/** The smallest and the largest of the seconds past checks have taken; none when there are fewer than two or they are all the same. */
export function waitRange(times: readonly number[] | undefined): { a: number; b: number } | undefined {
  if (!times || times.length < 2) return undefined;
  const a = Math.min(...times);
  const b = Math.max(...times);
  return a === b ? undefined : { a, b };
}
