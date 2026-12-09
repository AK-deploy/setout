/**
 * The words and selectors of the wide screens (1024 px and over, tested at 1280 x 720) that the shared pins do not hold: the result
 * of a check in one frame, the record beside the JSON a tool returns, and the list of checks as a table.
 * Where the finished code differs from the task as first written, the code is followed:
 *  - the picture has no scale bar (revision 1.1, point 2); its limits are the lines of the band under it;
 *  - the model line ("Uploaded photo", the model, the seconds, the rupees) stands under the picture on the left, not in the right column;
 *  - the rule table's words begin "From the rule table:" and the foot of the right column holds the decisions, with "Either can be
 *    undone." under both; there is no foot band on a wide page;
 *  - the scorecard's miss is the planted defect's own sentence followed by the confidence line ("Confidence high: seen by eye."), with
 *    no figure; "Passed at {v}." is gone and is asserted gone;
 *  - the check of a record is `?n=<n>&view=record`; its rows are the server's real record, so only the rows the task names are pinned;
 *  - a check made with no model says "No model: nothing was checked." across the three cells of the model, the count and the decided
 *    columns of its row of the table.
 */
import type { Pin } from '../words';

export const W = {
  // the result in one frame
  whereP1: { en: 'front, left corner', hi: 'सामने, बायाँ कोना', in: 'shared/words.ts' },
  worstFirst: { en: 'Worst first, by severity', hi: 'सबसे गंभीर पहले', in: 'shared/words.ts' },
  secondLook: { en: 'Second look', hi: 'दूसरी जाँच', in: 'shared/words.ts' },
  agree: { en: 'agree', hi: 'सहमत', in: 'shared/words.ts' },
  limitRepaired: { en: 'Checks whether each element is there, not where or how big.', hi: 'हर एलिमेंट है या नहीं, यह जाँचता है; कहाँ या कितना बड़ा, यह नहीं।', in: 'shared/words.ts' },
  confSeen: { en: 'Confidence {band}: seen by eye.', hi: 'भरोसा {band}: आँख से देखा।', in: 'web/src/ui/unit/repair/words.ts' },
  bandHigh: { en: 'high', hi: 'ऊँचा', in: 'web/src/ui/status-words.ts' },
  looksAgree: { en: 'Two looks agree', hi: 'दोनों जाँच सहमत', in: 'web/src/ui/status-words.ts' },
  uploaded: { en: 'Uploaded photo', hi: 'अपलोड की गई फ़ोटो', in: 'web/src/ui/result/text.ts' },
  virtualSite: { en: 'Virtual site', hi: 'बनावटी साइट', in: 'web/src/ui/result/text.ts' },
  site: { en: 'Site', hi: 'साइट', in: 'shared/words.ts' },
  drawing: { en: 'Drawing', hi: 'ड्रॉइंग', in: 'shared/words.ts' },
  ringCaption: { en: 'Ring: where the drawing puts it, within about {cm} cm.', hi: 'घेरा: ड्रॉइंग इसे यहाँ रखती है, लगभग {cm} cm के अंदर।', in: 'shared/words.ts' },
  severityHigh: { en: 'High severity.', hi: 'गंभीर।', in: 'web/src/ui/status-words.ts' },
  whyColumnMissing: {
    en: 'A column that is not there leaves the beams and slab above it without their support. Stop loading that bay until the structural engineer has seen it.',
    hi: 'जो कॉलम नहीं बना, उसके ऊपर के बीम और स्लैब बिना सहारे के रह जाते हैं। स्ट्रक्चरल इंजीनियर के देखने तक उस बे पर लोड न डालें।',
    in: 'web/src/ui/result/text.ts',
  },
  personAsk: { en: 'Confirm on site today, then tell the structural engineer or safety officer.', hi: 'आज साइट पर पुष्टि करें, फिर स्ट्रक्चरल इंजीनियर या सेफ्टी ऑफिसर को बताएँ।', in: 'shared/words.ts' },
  sourcesAndRecord: { en: 'Sources and record', hi: 'स्रोत और रिकॉर्ड', in: 'web/src/ui/result/text.ts' },
  back: { en: 'Back', hi: 'वापस', in: 'shared/words.ts' },
  checkAgain: { en: 'Check again', hi: 'फिर से जाँचें', in: 'shared/words.ts' },
  confirmedAt: { en: 'Confirmed {time}', hi: 'पुष्टि हुई, {time}', in: 'web/src/ui/result/text.ts' },
  next: { en: 'Next: {n}', hi: 'अगला: {n}', in: 'web/src/ui/result/text.ts' },
  draftIssue: { en: 'Draft the issue', hi: 'इश्यू ड्राफ़्ट करें', in: 'web/src/ui/result/text.ts' },

  // the scorecard as a table (web/src/ui/result/text.ts: scoreHead, scoreRows)
  scoreHead: { en: 'Scorecard for this view', hi: 'इस दृश्य का स्कोरकार्ड', in: 'web/src/ui/result/text.ts' },
  rowPlanted: { en: 'Defects planted in view', hi: 'दृश्य में डाली गई कमियाँ', in: 'web/src/ui/result/text.ts' },
  rowCaught: { en: 'Caught', hi: 'पकड़ी गईं', in: 'web/src/ui/result/text.ts' },
  rowMissed: { en: 'Missed', hi: 'छूट गईं', in: 'web/src/ui/result/text.ts' },
  rowNotJudged: { en: 'Not judged', hi: 'तय नहीं हुईं', in: 'web/src/ui/result/text.ts' },
  rowFalseAlarms: { en: 'False alarms', hi: 'ग़लत चेतावनियाँ', in: 'web/src/ui/result/text.ts' },

  // What was planted at the elements a fixture passes, which is what the scorecard names when the check misses it. Three have no
  // Hindi in the product, which shows their English with lang="en"; their Hindi pin is the English.
  storyColGround: { en: 'Ground-floor column C2 was set out 400 mm off its grid line.', hi: 'भूतल का कॉलम C2 अपनी ग्रिड लाइन से 400 mm हटाकर रखा गया।', in: 'shared/demo.ts|web/src/ui/result/text.ts' },
  storyBeamFront: { en: 'Front beam C2-C3 at second-floor level was cast 230 mm deep, not 450 mm.', hi: 'दूसरी मंज़िल के स्तर पर सामने का बीम C2-C3 450 mm की जगह 230 mm गहरा ढला।', in: 'shared/demo.ts|web/src/ui/result/text.ts' },
  storyColFirst: { en: 'First-floor column A4 stands 450 mm off the column below it.', hi: 'पहली मंज़िल का कॉलम A4 नीचे के कॉलम से 450 mm हटकर खड़ा है।', in: 'shared/demo.ts|web/src/ui/result/text.ts' },
  storyGuardA4: { en: 'No guardrail along edge A4-B4 of the working slab.', hi: 'No guardrail along edge A4-B4 of the working slab.', in: 'shared/demo.ts' },
  storyWallRear: { en: 'Rear wall panel A2-A3 on the ground floor has not been built.', hi: 'Rear wall panel A2-A3 on the ground floor has not been built.', in: 'shared/demo.ts' },
  storyStarterA1: { en: 'Starter bars above column A1 were cut off flush with the concrete.', hi: 'Starter bars above column A1 were cut off flush with the concrete.', in: 'shared/demo.ts' },

  // the record beside the JSON a tool returns (web/src/ui/result/text.ts: sameFindingAsJson, recordRowLabels, regionFractions)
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

  // the list of checks as a table (web/src/ui/result/text.ts: checksTitle, checksColumns, ofWords, openThisCheck, noModelRow)
  checksTitle: { en: 'Checks', hi: 'जाँचें', in: 'web/src/ui/result/text.ts' },
  colSheet: { en: 'Sheet', hi: 'शीट', in: 'web/src/ui/result/text.ts' },
  colTime: { en: 'Time', hi: 'समय', in: 'web/src/ui/result/text.ts' },
  colHow: { en: 'How made', hi: 'कैसे हुई', in: 'web/src/ui/result/text.ts' },
  colModel: { en: 'Model', hi: 'मॉडल', in: 'web/src/ui/result/text.ts' },
  colNeed: { en: 'Need a person', hi: 'इंसान देखे', in: 'web/src/ui/result/text.ts' },
  colDecided: { en: 'Decided', hi: 'तय हुए', in: 'web/src/ui/result/text.ts' },
  colTaken: { en: 'Time taken', hi: 'लगा समय', in: 'web/src/ui/result/text.ts' },
  colCost: { en: 'Cost', hi: 'ख़र्च', in: 'web/src/ui/result/text.ts' },
  ofWords: { en: '{n} of {total}', hi: '{total} में से {n}', in: 'web/src/ui/result/text.ts' },
  openThisCheck: { en: 'Open this check', hi: 'यह जाँच खोलें', in: 'web/src/ui/result/text.ts' },
  noModelRow: { en: 'No model: nothing was checked.', hi: 'मॉडल नहीं: कुछ जाँचा नहीं गया।', in: 'web/src/ui/result/text.ts' },
} as const satisfies Record<string, Pin>;

export const S = {
  // A pin that is only used under a scope names what is inside the scope and never the scope itself: in a chained locator
  // (`card.locator(S.scoreHead)`) Playwright does not let the scope element match a part of the selector, so a pin that began
  // with the scope's own class matched nothing. `tableWhy`, `tableStandard` and the four `score…` pins are short on purpose.
  /** The model line under the picture: how it was made, the model, the seconds and the rupees, one span each. */
  quietItem: 'p.quiet > span:not(.pr-print *)',

  /** The row of the list that is opened in place: its first line, the outcome and the two lines under it. */
  openRow: 'a.row--open',
  openHead: '.row--open .row-head',
  openOutcome: '.row--open .row-body b',
  openLines: '.row--open .row-line',

  /** The evidence of the open finding in the left pane: the pair, its pictures and tabs, and the one caption that starts with the plate. */
  evid: '.wx-evid',
  evCell: '.wx-evid .pair .ev',
  evImage: '.wx-evid .pair .ev img',
  evTab: '.wx-evid .pair .ev-tab',
  evCaption: '.wx-evid .ev-cap',
  evPlate: '.wx-evid .ev-cap .plate',

  /** The sentence for a person, the two decisions and what stands under them, at the foot of the right column. */
  ask: '.wx-ask',
  two: '.wx-two',
  twoAfter: '.wx-two > p.q',
  decided: '.wx-decided[data-decided]',
  decidedText: '.wx-decided > span',

  /** The rule table's reason and standards inside the open finding. */
  tableWhy: '.said-why',
  tableStandard: '.said-std',
  buttonSub: 'small',

  /** The scorecard: its heading, a row's head and number, and the named misses under the table. */
  scoreHead: 'h2',
  scoreHeads: 'tbody th',
  scoreNums: 'td.n',
  scoreMisses: 'tr.note li',

  /** The record: the line over the rows, the terms and descriptions, and the caption of the JSON. */
  recMore: 'details.more.wx-rec',
  recSummary: '.wx-rec > summary',
  recTerm: '.wx-rec dt',
  recDesc: '.wx-rec dd',
  jsonHead: '.wx-json h2',
  jsonBox: '.wx-json',

  /** The table of checks: its column heads and rows, and the headline of the picked check at the right. */
  listHeads: '.wx-checks thead th',
  listRows: '.wx-checks tbody tr',
  pickedAnswer: '.wx-checks h2.answer',
} as const;
