import type { Pin } from '../words';

/**
 * The words and selectors of the main path (flow.e2e.ts): the virtual site, the check, the wait, its result and the list of
 * checks. They sit here so that the shared files stay as they are. Where the finished code differs from the task as first
 * written, the code is followed:
 *  - the tally the Details sheet says is the sentence of `scoreLine` in web/src/ui/result/text.ts (caught, missed, not judged, false alarms);
 *  - the id of a station and its place are written apart (`P1` in shared/demo.ts, the place in shared/words.ts), so the pin holds the place and the test joins the id to it;
 *  - the scene's name carries the station's id as `{id}`;
 *  - `checks` is the key the stopped page offers (capture/words.ts) and `checksTitle` is the list's own title.
 */

export const W = {
  checkAgain: { en: 'Check again', hi: 'फिर से जाँचें', in: 'shared/words.ts' },
  notFound: { en: 'Page not found', hi: 'पेज नहीं मिला', in: 'shared/words.ts' },

  // the virtual site and the wait (web/src/ui/capture/site-words.ts)
  whereToStand: { en: 'Where to stand', hi: 'कहाँ खड़े हों', in: 'web/src/ui/capture/site-words.ts' },
  floors: { en: 'Floors to check', hi: 'किन मंज़िलों की जाँच', in: 'web/src/ui/capture/site-words.ts' },
  allFloors: { en: 'All floors', hi: 'सभी मंज़िलें', in: 'web/src/ui/capture/site-words.ts' },
  turnLeft: { en: 'Turn left', hi: 'बाएँ घुमाएँ', in: 'web/src/ui/capture/site-words.ts' },
  turnRight: { en: 'Turn right', hi: 'दाएँ घुमाएँ', in: 'web/src/ui/capture/site-words.ts' },
  sceneName: { en: 'The virtual site, as built, seen from station {id}.', hi: 'वर्चुअल साइट, जैसी बनी है, स्टेशन {id} से।', in: 'web/src/ui/capture/site-words.ts' },
  /** What a station says after its id (`P1, front, left corner`): the place of the first one. */
  stationWhere: { en: 'front, left corner', hi: 'सामने, बायाँ कोना', in: 'shared/words.ts' },
  /** The job line of the title block: the sample project's name, which the title block writes without its middle dot. */
  siteProject: { en: 'Shanti Residency · Block A', hi: 'Shanti Residency · Block A', in: 'shared/demo.ts' },
  answerReady: { en: 'Answer ready', hi: 'जवाब आ गया', in: 'web/src/ui/capture/site-words.ts' },
  /** Said by the camera pages, not by the virtual site: kept for the tests of those pages that import it. */
  willNotLook: { en: 'A check will not look at the picture.', hi: 'जाँच में तस्वीर को कोई नहीं देखेगा।', in: 'web/src/ui/capture/words.ts' },
  stopped: { en: 'Stopped waiting.', hi: 'इंतज़ार बंद किया।', in: 'web/src/ui/capture/words.ts' },
  mayFinish: { en: 'The check may still finish and appear in Checks.', hi: 'जाँच फिर भी पूरी होकर “जाँचें” में दिख सकती है।', in: 'web/src/ui/capture/words.ts' },
  /** The key the stopped page offers to the list of checks. */
  checks: { en: 'Checks', hi: 'जाँचें', in: 'web/src/ui/capture/words.ts' },

  // the result (web/src/ui/result/sheet-words.ts, text.ts)
  startWith: { en: 'Start with', hi: 'शुरू करें', in: 'web/src/ui/result/sheet-words.ts' },
  /** The tally of the Details sheet: the name of the pegs, read by a screen reader. */
  scoreLine: {
    en: '{planted} defects were planted in this view: {caught} caught, {missed} missed, {nj} not judged, {fa} false alarms.',
    hi: 'इस दृश्य में {planted} कमियाँ जानबूझकर रखी गईं: {caught} पकड़ी गईं, {missed} छूटीं, {nj} तय नहीं हुईं, {fa} ग़लत चेतावनी।',
    in: 'web/src/ui/result/text.ts',
  },

  // the list of checks (web/src/ui/start/RevisionTable.tsx)
  checksTitle: { en: 'Checks', hi: 'पिछली जाँचें', in: 'web/src/ui/start/RevisionTable.tsx' },
  when: { en: 'When', hi: 'कब', in: 'web/src/ui/start/RevisionTable.tsx' },
  view: { en: 'View', hi: 'व्यू', in: 'web/src/ui/start/RevisionTable.tsx' },
  result: { en: 'Result', hi: 'नतीजा', in: 'web/src/ui/start/RevisionTable.tsx' },
  noModelRow: { en: 'No model: nothing was checked.', hi: 'मॉडल नहीं: कुछ जाँचा नहीं गया।', in: 'web/src/ui/start/RevisionTable.tsx' },
  dayReport: { en: 'Day report', hi: 'दिन की रिपोर्ट', in: 'web/src/ui/start/RevisionTable.tsx' },
  onlyThisBrowser: { en: 'Checks are visible only in the browser that made them.', hi: 'जाँच सिर्फ़ उसी ब्राउज़र में दिखती है जिसने उसे बनाया।', in: 'web/src/ui/result/text.ts' },

  // What was planted, by element (shared/demo.ts; the Hindi is STORY_HI of web/src/ui/result/text.ts). Only the planted defects
  // the fixture does not flag are listed: those are the ones the Details sheet can name as missed. Three have no Hindi in the
  // product, which shows their English with lang="en"; their Hindi pin is the English.
  storyColGround: { en: 'Ground-floor column C2 was set out 400 mm off its grid line.', hi: 'भूतल का कॉलम C2 अपनी ग्रिड लाइन से 400 mm हटाकर रखा गया।', in: 'shared/demo.ts|web/src/ui/result/text.ts' },
  storyBeamFront: { en: 'Front beam C2-C3 at second-floor level was cast 230 mm deep, not 450 mm.', hi: 'दूसरी मंज़िल के स्तर पर सामने का बीम C2-C3 450 mm की जगह 230 mm गहरा ढला।', in: 'shared/demo.ts|web/src/ui/result/text.ts' },
  storyColFirst: { en: 'First-floor column A4 stands 450 mm off the column below it.', hi: 'पहली मंज़िल का कॉलम A4 नीचे के कॉलम से 450 mm हटकर खड़ा है।', in: 'shared/demo.ts|web/src/ui/result/text.ts' },
  storyGuardA4: { en: 'No guardrail along edge A4-B4 of the working slab.', hi: 'No guardrail along edge A4-B4 of the working slab.', in: 'shared/demo.ts' },
  storyWallRear: { en: 'Rear wall panel A2-A3 on the ground floor has not been built.', hi: 'Rear wall panel A2-A3 on the ground floor has not been built.', in: 'shared/demo.ts' },
  storyStarterA1: { en: 'Starter bars above column A1 were cut off flush with the concrete.', hi: 'Starter bars above column A1 were cut off flush with the concrete.', in: 'shared/demo.ts' },
} as const satisfies Record<string, Pin>;

export const S = {
  /** The simulated site's picture is one canvas inside the focusable scene. */
  siteCanvas: 'canvas',
  /** The page of a check that gave no result and says why (the stopped page); the only `data-state` the virtual site writes. */
  refused: '[data-state="refused"]',
  /** The plan of stations: a radio group of four stations, each a 48 px key over the drawing. */
  stationPlan: 'div.stp',
  station: 'button.stb[role="radio"]',
  /** The two keys of the turn mark on the scene. */
  turnKey: '.turn-k',
  /** The wait: a status that only a screen reader reads, the plumb bob, and the timing string with its line `.lf`. */
  wait: '.wait[role="status"]',
  bob: '.wait .bob-s1',
  waitString: '.prog .lf',
  /** The Details sheet's scorecard: one peg for each planted defect it judged. */
  pegs: '.pegs',
  peg: '.peg',
  /** The scorecard section under the Details rows, and the story of each defect named in its open row of misses. */
  scorecard: '.rec-score',
  missedStory: '.rec-named li > span',
  /** The list of checks: one `tr` for each check (the ruled empty rows after them are `gz`), its link, its picture, the total after its plate. */
  checkRow: 'tbody tr:not(.gz)',
  checkLink: 'a.rev-go',
  checkThumb: 'svg.rev-pic',
  checkOf: '.rev-of',
} as const;
