import type { Pin } from '../words';

/**
 * The words and selectors of the main path (flow.e2e.ts): the virtual site, the check, the wait, its result and the list of
 * checks. They sit here so that the shared files stay as BT-04 left them. Where the finished code differs from the task as first
 * written, the code is followed:
 *  - the wait names the second look in the sentence the code says ("It looks a second time at what it flags, up to 16 in one check.");
 *  - the list head says "Worst first, by severity" and "Second look" (not "Confidence");
 *  - the virtual site's caption band says its placing line with the figure of the view, so a "cm" is on it.
 */

export const W = {
  confidence: { en: 'Confidence', hi: 'भरोसा', in: 'shared/words.ts' },
  /** The tail of the count sentence, which no screen of a check made with no model may say. */
  needTail: { en: 'need a person', hi: 'को इंसान देखे', in: 'shared/words.ts' },
  worstFirst: { en: 'Worst first, by severity', hi: 'सबसे गंभीर पहले', in: 'shared/words.ts' },
  secondLook: { en: 'Second look', hi: 'दूसरी जाँच', in: 'shared/words.ts' },
  startWorst: { en: 'Start with {n}, the worst', hi: '{n} से शुरू करें, सबसे गंभीर', in: 'shared/words.ts' },
  limitRepaired: { en: 'Checks whether each element is there, not where or how big.', hi: 'हर एलिमेंट है या नहीं, यह जाँचता है; कहाँ या कितना बड़ा, यह नहीं।', in: 'shared/words.ts' },
  checkAgain: { en: 'Check again', hi: 'फिर से जाँचें', in: 'shared/words.ts' },
  noChecks: { en: 'No checks yet', hi: 'अभी कोई जाँच नहीं', in: 'shared/words.ts' },
  noChecksDo: { en: 'Make the first one on the virtual site.', hi: 'पहली जाँच वर्चुअल साइट पर करें।', in: 'shared/words.ts' },
  tryVirtualSite: { en: 'Try the virtual site', hi: 'वर्चुअल साइट आज़माएँ', in: 'shared/words.ts' },
  notFound: { en: 'Page not found', hi: 'पेज नहीं मिला', in: 'shared/words.ts' },

  // the virtual site and the wait (web/src/ui/capture/words.ts)
  whereToStand: { en: 'Where to stand', hi: 'कहाँ खड़े हों', in: 'web/src/ui/capture/words.ts' },
  siteAria: { en: 'Simulated site. Drag, or use the arrow keys, to look around.', hi: 'बनावटी साइट। देखने के लिए खींचें या तीर कुंजियाँ दबाएँ।', in: 'web/src/ui/capture/words.ts' },
  willNotLook: { en: 'A check will not look at the picture.', hi: 'जाँच में तस्वीर को कोई नहीं देखेगा।', in: 'web/src/ui/capture/words.ts' },
  waitWhat: { en: 'Checking {n} elements, each on its own close-up.', hi: '{n} एलिमेंट की जाँच हो रही है, हर एक अपने क्लोज़-अप पर।', in: 'web/src/ui/capture/words.ts' },
  waitSecond: { en: 'It looks a second time at what it flags, up to 16 in one check.', hi: 'जिन पर चेतावनी आए उन्हें दोबारा देखा जाता है, एक जाँच में 16 तक।', in: 'web/src/ui/capture/words.ts' },
  oneMeasured: { en: 'One measured check of a full view took 96 s.', hi: 'पूरे दृश्य की एक नापी गई जाँच में 96 सेकंड लगे।', in: 'web/src/ui/capture/words.ts' },
  stopWaiting: { en: 'Stop waiting', hi: 'इंतज़ार बंद करें', in: 'web/src/ui/capture/words.ts' },
  running: { en: 'Check running', hi: 'जाँच चल रही है', in: 'web/src/ui/capture/words.ts' },
  stopped: { en: 'Stopped waiting.', hi: 'इंतज़ार बंद किया।', in: 'web/src/ui/capture/words.ts' },
  mayFinish: { en: 'The check may still finish and appear in Checks.', hi: 'जाँच फिर भी पूरी होकर “जाँचें” में दिख सकती है।', in: 'web/src/ui/capture/words.ts' },
  checks: { en: 'Checks', hi: 'जाँचें', in: 'web/src/ui/capture/words.ts' },

  // the result (web/src/ui/result/text.ts, parts.tsx)
  savePicture: { en: 'Save picture', hi: 'तस्वीर सेव करें', in: 'web/src/ui/result/text.ts' },
  showDrawing: { en: 'Show the drawing', hi: 'ड्रॉइंग दिखाएँ', in: 'web/src/ui/result/parts.tsx' },
  scoreLine: {
    en: '{planted} defects were planted in this view: {caught} caught, {missed} missed, {nj} not judged, {fa} false alarms.',
    hi: 'इस दृश्य में {planted} कमियाँ जानबूझकर रखी गईं: {caught} पकड़ी गईं, {missed} छूटीं, {nj} तय नहीं हुईं, {fa} ग़लत चेतावनी।',
    in: 'web/src/ui/result/text.ts',
  },
  missedSummary: { en: '{n} missed', hi: '{n} छूटीं', in: 'web/src/ui/result/text.ts' },

  // the list of checks. The plural of the first sentence is made by code in text.ts ("check${n === 1 ? '' : 's'}"), so its
  // plural form is held by the unit tests of that file.
  checksTop: {
    en: '{n} checks on this phone. {m} findings still to decide.',
    hi: 'इस फ़ोन पर {n} जाँच। {m} पर फ़ैसला बाकी।',
    in: 'web/src/ui/result/text.ts|web/src/ui/result/checks.test.ts',
  },
  needDecided: { en: '{need} need a person, {done} decided', hi: '{need} को इंसान देखे, {done} पर फ़ैसला हुआ', in: 'web/src/ui/result/text.ts' },
  noModelRow: { en: 'No model: nothing was checked.', hi: 'मॉडल नहीं: कुछ जाँचा नहीं गया।', in: 'web/src/ui/result/text.ts' },
  dayReport: { en: 'Day report', hi: 'दिन की रिपोर्ट', in: 'web/src/ui/result/text.ts' },
  madePhoto: { en: 'photo', hi: 'फ़ोटो', in: 'web/src/ui/result/text.ts' },
  madeVirtual: { en: 'virtual site', hi: 'बनावटी साइट', in: 'web/src/ui/result/text.ts' },
  onlyThisBrowser: { en: 'Checks are visible only in the browser that made them.', hi: 'जाँच सिर्फ़ उसी ब्राउज़र में दिखती है जिसने उसे बनाया।', in: 'web/src/ui/result/text.ts' },

  // What was planted, by element (shared/demo.ts; the Hindi is STORY_HI of web/src/ui/result/text.ts). Only the planted defects
  // the fixture does not flag are listed: those are the ones the scorecard can name as missed. Three have no Hindi in the product,
  // which shows their English with lang="en"; their Hindi pin is the English.
  storyColGround: { en: 'Ground-floor column C2 was set out 400 mm off its grid line.', hi: 'भूतल का कॉलम C2 अपनी ग्रिड लाइन से 400 mm हटाकर रखा गया।', in: 'shared/demo.ts|web/src/ui/result/text.ts' },
  storyBeamFront: { en: 'Front beam C2-C3 at second-floor level was cast 230 mm deep, not 450 mm.', hi: 'दूसरी मंज़िल के स्तर पर सामने का बीम C2-C3 450 mm की जगह 230 mm गहरा ढला।', in: 'shared/demo.ts|web/src/ui/result/text.ts' },
  storyColFirst: { en: 'First-floor column A4 stands 450 mm off the column below it.', hi: 'पहली मंज़िल का कॉलम A4 नीचे के कॉलम से 450 mm हटकर खड़ा है।', in: 'shared/demo.ts|web/src/ui/result/text.ts' },
  storyGuardA4: { en: 'No guardrail along edge A4-B4 of the working slab.', hi: 'No guardrail along edge A4-B4 of the working slab.', in: 'shared/demo.ts' },
  storyWallRear: { en: 'Rear wall panel A2-A3 on the ground floor has not been built.', hi: 'Rear wall panel A2-A3 on the ground floor has not been built.', in: 'shared/demo.ts' },
  storyStarterA1: { en: 'Starter bars above column A1 were cut off flush with the concrete.', hi: 'Starter bars above column A1 were cut off flush with the concrete.', in: 'shared/demo.ts' },
} as const satisfies Record<string, Pin>;

export const S = {
  /** The simulated site's picture is one canvas inside the focusable view. */
  siteCanvas: 'canvas',
  /** The view the virtual site shows, the same while a check is out, and the stopped page. */
  looking: '[data-state="looking"]',
  waiting: '[data-state="wait"]',
  refused: '[data-state="refused"]',
  /** What the check is doing, announced as a status. */
  waitLine: 'p.cap-wait',
  /** The seconds since the check was sent. */
  timer: 'b[role="timer"]',
  /** A row of the list of checks: its sheet, and what is left to decide (or that no model looked). */
  rowSheet: '.cl-what',
  rowCount: '.cl-n',
} as const;
