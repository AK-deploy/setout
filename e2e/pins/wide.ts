/**
 * The words and selectors of the laptop's own screens that the shared pins do not hold: the sheet lying on the board from 960 px,
 * the result and a finding in that frame, and the Details of a check beside the JSON a tool returns.
 * There is one markup for the phone and the laptop (`web/src/ui/kit/Sheet.tsx`): from 960 px, or short and landscape, CSS draws
 * a 4 px border, centring marks and zone numbers and letters, the picture on the left and a 420 px strip on the right with the
 * title block at its foot. Where the finished code differs from the task as first written, the code is followed:
 *  - the result has no `section.panel`; its strip is the field (`main`), which stands right of the picture, so the result's strip
 *    is `SEL.main` and `SEL.panel` is the strip of a finding;
 *  - the decided stamp stands in the head of a finding (the strip's top), not in the title block; the title block holds Undo and
 *    Next, the keys;
 *  - the block of what an agent receives is `.rec-json pre` (the Details of a finding), not a `.msg`;
 *  - the model's words, its name, the seconds and the rupees are on no face of a result or a finding: they are rows of the
 *    Details, whose own words are pinned here.
 */
import type { Pin } from '../words';

export const W = {
  // the picture and the sheet it stands on
  whereP1: { en: 'front, left corner', hi: 'सामने, बायाँ कोना', in: 'shared/words.ts' },
  uploaded: { en: 'Uploaded photo', hi: 'अपलोड की गई फ़ोटो', in: 'web/src/ui/setup/record.ts' },
  virtualSite: { en: 'Virtual site', hi: 'वर्चुअल साइट', in: 'shared/words.ts' },
  site: { en: 'Site', hi: 'साइट', in: 'shared/words.ts' },
  drawing: { en: 'Drawing', hi: 'ड्रॉइंग', in: 'shared/words.ts' },

  // a finding's face
  whyColumnMissing: {
    en: 'A column that is not there leaves the beams and slab above it without their support. Stop loading that bay until the structural engineer has seen it.',
    hi: 'जो कॉलम नहीं बना, उसके ऊपर के बीम और स्लैब बिना सहारे के रह जाते हैं। स्ट्रक्चरल इंजीनियर के देखने तक उस बे पर लोड न डालें।',
    in: 'web/src/ui/result/text.ts',
  },
  findingMark: { en: 'Finding {n}', hi: 'नतीजा {n}', in: 'web/src/ui/result/sheet-words.ts' },
  confirmedStamp: { en: 'Confirmed', hi: 'पुष्टि हुई', in: 'web/src/ui/result/sheet-words.ts' },
  startWith: { en: 'Start with', hi: 'शुरू करें', in: 'web/src/ui/result/sheet-words.ts' },
  next: { en: 'Next', hi: 'अगला', in: 'web/src/ui/result/sheet-words.ts' },
  back: { en: 'Back', hi: 'पीछे', in: 'web/src/ui/kit/TitleBlock.tsx' },
  checkAgain: { en: 'Check again', hi: 'फिर से जाँचें', in: 'shared/words.ts' },
  draftIssue: { en: 'Draft the issue', hi: 'इश्यू ड्राफ़्ट करें', in: 'web/src/ui/result/text.ts' },

  // What was planted at the elements a fixture passes, which is what the Details of a virtual-site check names when it missed them.
  // Three have no Hindi in the product, which shows their English with lang="en"; their Hindi pin is the English.
  storyColGround: { en: 'Ground-floor column C2 was set out 400 mm off its grid line.', hi: 'भूतल का कॉलम C2 अपनी ग्रिड लाइन से 400 mm हटाकर रखा गया।', in: 'shared/demo.ts|web/src/ui/result/text.ts' },
  storyBeamFront: { en: 'Front beam C2-C3 at second-floor level was cast 230 mm deep, not 450 mm.', hi: 'दूसरी मंज़िल के स्तर पर सामने का बीम C2-C3 450 mm की जगह 230 mm गहरा ढला।', in: 'shared/demo.ts|web/src/ui/result/text.ts' },
  storyColFirst: { en: 'First-floor column A4 stands 450 mm off the column below it.', hi: 'पहली मंज़िल का कॉलम A4 नीचे के कॉलम से 450 mm हटकर खड़ा है।', in: 'shared/demo.ts|web/src/ui/result/text.ts' },
  storyGuardA4: { en: 'No guardrail along edge A4-B4 of the working slab.', hi: 'No guardrail along edge A4-B4 of the working slab.', in: 'shared/demo.ts' },
  storyWallRear: { en: 'Rear wall panel A2-A3 on the ground floor has not been built.', hi: 'Rear wall panel A2-A3 on the ground floor has not been built.', in: 'shared/demo.ts' },
  storyStarterA1: { en: 'Starter bars above column A1 were cut off flush with the concrete.', hi: 'Starter bars above column A1 were cut off flush with the concrete.', in: 'shared/demo.ts' },

  // The Details of a check (web/src/ui/result/RecordSheet.tsx, CheckDetails.tsx, record.ts) and the way an agent reads them.
  // The Details says the two "saw" and "rule table" labels without the colon (`.replace(/:$/, '')`), so the pin is the part both hold.
  saidModel: { en: '{model} saw', hi: '{model} ने देखा', in: 'shared/words.ts' },
  saidTable: { en: 'From the rule table', hi: 'नियम तालिका से', in: 'shared/words.ts' },
  looksAgree: { en: 'Two looks agree', hi: 'दोनों जाँच सहमत', in: 'web/src/ui/status-words.ts' },
  confSeen: { en: 'Confidence {band}: seen by eye.', hi: 'भरोसा {band}: आँख से देखा।', in: 'web/src/ui/unit/repair/words.ts' },
  tally: {
    en: '{planted} defects were planted in this view: {caught} caught, {missed} missed, {nj} not judged, {fa} false alarms.',
    hi: 'इस दृश्य में {planted} कमियाँ जानबूझकर रखी गईं: {caught} पकड़ी गईं, {missed} छूटीं, {nj} तय नहीं हुईं, {fa} ग़लत चेतावनी।',
    in: 'web/src/ui/result/text.ts',
  },
  agentFold: { en: 'Let an agent read these checks', hi: 'किसी एजेंट को ये जाँचें पढ़ने दें', in: 'web/src/ui/result/AgentFold.tsx' },
  sameFinding: { en: 'The same finding, as an agent receives it over MCP', hi: 'यही फ़ाइंडिंग, जैसी एजेंट को MCP पर मिलती है', in: 'web/src/ui/result/text.ts' },
  recProject: { en: 'Project record, element', hi: 'प्रोजेक्ट रिकॉर्ड, एलिमेंट', in: 'web/src/ui/result/text.ts' },
  recGrid: { en: 'Grid reference', hi: 'ग्रिड रेफ़रेंस', in: 'web/src/ui/result/text.ts' },
  recRegion: { en: 'Photo region', hi: 'फ़ोटो का हिस्सा', in: 'web/src/ui/result/text.ts' },
  recPhotoSha: { en: 'Photo SHA-256', hi: 'फ़ोटो SHA-256', in: 'web/src/ui/result/text.ts' },
  recDesignSha: { en: 'Design picture SHA-256', hi: 'डिज़ाइन तस्वीर SHA-256', in: 'web/src/ui/result/text.ts' },
  recModel: { en: 'Model', hi: 'मॉडल', in: 'web/src/ui/result/text.ts' },
  recTime: { en: 'Time', hi: 'समय', in: 'web/src/ui/result/text.ts' },
  recCost: { en: 'Cost', hi: 'ख़र्च', in: 'web/src/ui/result/text.ts' },
  regionFractions: { en: 'x {x0} to {x1}, y {y0} to {y1}', hi: 'x {x0} से {x1}, y {y0} से {y1}', in: 'web/src/ui/result/text.ts' },

  // The Details of a finding, row by row (web/src/ui/result/RecordSheet.tsx).
  recConfidence: { en: 'Confidence', hi: 'भरोसा', in: 'shared/words.ts' },
  secondLook: { en: 'Second look', hi: 'दूसरी जाँच', in: 'shared/words.ts' },
  decidedBy: { en: 'Decided by', hi: 'तय करने का आधार', in: 'shared/words.ts' },
  basisTwo: {
    en: 'Two looks at a close-up of this element. Code does not measure position or size from a photo.',
    hi: 'इस एलिमेंट के क्लोज़-अप पर दो जाँच। कोड फ़ोटो से जगह या साइज़ नहीं नापता।',
    in: 'web/src/ui/unit/repair/words.ts',
  },
  sevHigh: { en: 'High severity.', hi: 'गंभीर।', in: 'web/src/ui/status-words.ts' },
  bandHigh: { en: 'high', hi: 'ऊँचा', in: 'web/src/ui/status-words.ts' },

  // the list of checks as a revision table (web/src/ui/start/RevisionTable.tsx)
  checksTitle: { en: 'Checks', hi: 'पिछली जाँचें', in: 'web/src/ui/start/RevisionTable.tsx' },
  number: { en: 'Number', hi: 'क्रम', in: 'web/src/ui/start/RevisionTable.tsx' },
  when: { en: 'When', hi: 'कब', in: 'web/src/ui/start/RevisionTable.tsx' },
  view: { en: 'View', hi: 'व्यू', in: 'web/src/ui/start/RevisionTable.tsx' },
  result: { en: 'Result', hi: 'नतीजा', in: 'web/src/ui/start/RevisionTable.tsx' },
  dayReport: { en: 'Day report', hi: 'दिन की रिपोर्ट', in: 'web/src/ui/start/RevisionTable.tsx' },
  noModelRow: { en: 'No model: nothing was checked.', hi: 'मॉडल नहीं: कुछ जाँचा नहीं गया।', in: 'web/src/ui/start/RevisionTable.tsx' },
} as const satisfies Record<string, Pin>;

export const S = {
  // A pin that is only used under a scope names what is inside the scope and never the scope itself: in a chained locator
  // (`card.locator(S.x)`) Playwright does not let the scope element match a part of the selector.

  /** The laptop frame: the zone numbers and letters round the border, and the centring marks at the middle of each side. */
  zones: '.zones',
  centring: '.cm',

  /** The result's left column: the picture whole, with the cut switch hung under it. */
  top: '.r-top',
  picture: '.r-pic',

  /** A finding's strip, its top and its face: the answer, the stamp when decided, the reason line, the standards line. */
  answer: 'h1.t-answer',
  decided: '.f-stamp[data-decided]',
  decidedStamp: '.f-stamp .stamp',
  standards: '.f-why .ref',

  /** The Details: the ruled schedule's rows, their terms and values, and the JSON beside it with its caption. */
  recRows: '.rec .rows > *',
  recTerm: '.rec .rows dt',
  recValue: '.rec .rows dd',
  json: '.rec-json',
  jsonHead: '.rec-json > p',
  jsonBox: '.rec-json pre',

  /** The Details' ruled schedule row by row: a row, its label and its value (a row is found by its label). */
  recRow: '.rec-rows > div',
  recLabel: 'dt.lab',
  recVal: 'dd.val',
  /** The model's words stand in quotation marks; the confidence is a string of three bays. */
  quote: 'q',
  conf: 'svg.conf',

  /** The scorecard of a virtual-site check on the Details: one peg for each planted defect, and the fold that lets an agent read the checks. */
  pegs: '.pegs',
  peg: '.peg',
  agentFold: '.rec-agent .fold-head',
  /** The scorecard section under the rows, and the story of each defect named in its open row of misses (one `li > span` each). */
  scorecard: '.rec-score',
  missedStory: '.rec-named li > span',

  /** The list of checks: its column heads, one `tr` for each check, the ruled empty rows after them (`gz`), a check's link, its count after the plate, and the mark of a check made with no model. */
  heads: '.rev thead th',
  checkRow: '.rev tbody tr:not(.gz)',
  ghostRow: '.rev tbody tr.gz',
  checkLink: 'a.rev-go',
  checkOf: '.rev-of',
  noModelTag: '.tag-none',
} as const;
