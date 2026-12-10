/**
 * The words and selectors of the buyer's records (`/records/:project`), the unit pages (`/units/:project/:sheet`, `/unit/:id`) and
 * the scoreboard (`/scoreboard`) that the shared pins do not hold. Written by reading the finished code:
 * `web/src/ui/unit/` (Records, recordData, UnitsLive, UnitSheet, AnswerHead, AnswerNamed, AnswerNoMatch, AnswerPlace, PlateCompare,
 * PlannedRows, rows), `web/src/ui/capture/` (SheetStart, CamView), `web/src/ui/Scoreboard.tsx`, `eval/core/words.ts`,
 * `shared/unit/words.ts`, `shared/place/words.ts`, `shared/records.ts`.
 *
 * Where the finished code differs from the task as first written, the code is followed:
 * - the records page is one schedule titled "Records" (the title is written in Records.tsx, not in `REC`); its mark cell counts the rows;
 * - the tick and the cross at the end of a comparison are named 'matches' / 'does not match' (AnswerHead.tsx `EndMark`), so `differs`
 *   pins 'does not match';
 * - the page before the camera (`/units/...`) still says the no-model notice, so `willNotLook` stays;
 * - a unit answer is the sheet `.page.s7`; its two-line answer is the page's `h1` (`.t-answer`), and `.u-top` carries `data-outcome`;
 * - the scoreboard's title is "Same sealed cases, three builds." (three builds, no "The"); a hash on it is shown whole;
 * - the page before the camera writes its room in the page's language (`sheetRoom` runs `whereText`), so `room` is the pin of both
 *   pages; the sheet's mark is named 'Sheet F3', the drawing 'Sheet F3, stations 1 and 2' the first time on a phone;
 * - an answer's marks, rows and comparison are named by what a screen reader hears: the level's name (AnswerHead.tsx), the word of
 *   a row's pictogram (a hidden span in its label, rows.ts) and the sentence a row stands for (a hidden span in its value).
 */
import type { Pin } from '../words';

export const W = {
  // The sample job
  /** The job's name as the title block says it: the sample job has its own Hindi. */
  projectName: { en: 'Plant building, sample job', hi: 'प्लांट बिल्डिंग, सैंपल जॉब', in: 'shared/place/sheet.ts' },
  /** The room of the seeded checks: the place's own room, which has its Hindi name. */
  room: { en: 'Level 3 plant room', hi: 'लेवल 3 प्लांट रूम', in: 'examples/plant-building/job.json' },
  level: { en: 'Level {n}', hi: 'लेवल {n}', in: 'shared/types.ts' },

  // The records page: one schedule of order lines
  /** The title of the schedule: the hidden heading, the table's name and the first line of the title block. */
  orders: { en: 'Records', hi: 'रिकॉर्ड', in: 'web/src/ui/unit/Records.tsx' },
  order: { en: 'Order', hi: 'ऑर्डर', in: 'web/src/ui/unit/recordData.ts' },
  unit: { en: 'Unit', hi: 'यूनिट', in: 'web/src/ui/unit/recordData.ts' },
  delivery: { en: 'Delivery', hi: 'डिलीवरी', in: 'web/src/ui/unit/recordData.ts' },
  submittalLabel: { en: 'Submittal', hi: 'सबमिटल', in: 'web/src/ui/unit/recordData.ts' },
  p6: { en: 'P6', hi: 'P6', in: 'web/src/ui/unit/recordData.ts' },
  /** The names of the tick and of the empty tag with the cross. */
  yes: { en: 'yes', hi: 'हाँ', in: 'web/src/ui/unit/recordData.ts' },
  none: { en: 'none', hi: 'नहीं', in: 'web/src/ui/unit/recordData.ts' },
  /** What a screen reader hears for the mark cell of the title block: the number of rows. */
  orderLines: { en: '{n} order lines', hi: '{n} ऑर्डर लाइन', in: 'web/src/ui/unit/recordData.ts' },
  orderLine1: { en: '1 order line', hi: '1 ऑर्डर लाइन', in: 'web/src/ui/unit/recordData.ts' },
  /** The small line under an order: 'line 3'. */
  line: { en: 'line {n}', hi: 'लाइन {n}', in: 'web/src/ui/unit/Records.tsx' },
  loadSample: { en: 'Load the sample job', hi: 'सैंपल जॉब खोलें', in: 'web/src/ui/unit/recordData.ts' },
  /** An order line as the buyer writes it ('PO 1045 line 3'), and in Hindi the product's own form ('PO 1045 लाइन 3'). */
  orderLineOf: { en: '{po} line {n}', hi: '{po} लाइन {n}', in: 'shared/records.ts' },
  /** The server's sentence for a project that carries no records (the page shows it as it is, marked English). */
  noRecords: { en: 'This project carries no records. Send them with the question.', hi: 'This project carries no records. Send them with the question.', in: 'server/photo/route.ts' },

  // The page before the camera
  startCamera: { en: 'Start camera', hi: 'कैमरा शुरू करें', in: 'web/src/ui/capture/words.ts' },
  /** The key of the camera view once the camera is on. */
  check: { en: 'Check', hi: 'जाँचें', in: 'web/src/ui/capture/CamView.tsx' },
  willNotLook: { en: 'A check will not look at the picture.', hi: 'जाँच में तस्वीर को कोई नहीं देखेगा।', in: 'web/src/ui/capture/words.ts' },
  /** The sheet's mark at poster size, and the mark cell of the title block of an answer: named as the sheet. */
  sheetName: { en: 'Sheet {id}', hi: 'शीट {id}', in: 'web/src/ui/draw/StationSketch.tsx' },
  /** The drawing of the sheet the first time on a phone: the stations are in it. */
  sheetStations: { en: 'Sheet {id}, stations 1 and 2', hi: 'शीट {id}, स्टेशन 1 और 2', in: 'web/src/ui/draw/StationSketch.tsx' },
  /** The tab hung from the sheet's lower left corner: on a laptop, and where the page was opened from inside the product. */
  printSheet: { en: 'Print this sheet', hi: 'यह शीट प्रिंट करें', in: 'web/src/ui/draw/StationSketch.tsx' },
  /** The sheet's own code in a frame, for a laptop: it hands the page to a phone. */
  openOnPhone: { en: 'Open on phone: scan this code', hi: 'फ़ोन पर खोलें: यह कोड स्कैन करें', in: 'web/src/ui/draw/StationSketch.tsx' },
  scaleName: { en: 'Scale 1 to {n}', hi: 'स्केल 1:{n}', in: 'web/src/ui/capture/SheetStart.tsx' },

  // Missing pages
  notFound: { en: 'Page not found', hi: 'पेज नहीं मिला', in: 'shared/words.ts' },
  notFoundDo: { en: 'The link may be old.', hi: 'लिंक पुराना हो सकता है।', in: 'shared/words.ts' },
  goToStart: { en: 'Go to the start', hi: 'शुरुआत पर जाएँ', in: 'shared/words.ts' },

  // The five answers about a unit
  right: { en: 'Right unit, right place', hi: 'सही यूनिट, सही जगह', in: 'shared/words.ts' },
  elsewhere: { en: 'Right model, planned elsewhere', hi: 'सही मॉडल, प्लान में दूसरी जगह', in: 'shared/words.ts' },
  noOrder: { en: 'On no order', hi: 'किसी ऑर्डर में नहीं', in: 'shared/words.ts' },
  cannotRead: { en: 'Cannot read the plate', hi: 'प्लेट पढ़ी नहीं जा सकी', in: 'shared/words.ts' },
  cannotPlace: { en: 'Cannot place', hi: 'जगह तय नहीं हो सकी', in: 'shared/place/words.ts' },

  // The sentences of an answer: the names a screen reader hears, and the reason lines
  rightLine: { en: '{tag} on pad {pad}, {level}, as planned.', hi: '{tag} पैड {pad} पर, {level}, प्लान के अनुसार।', in: 'shared/unit/words.ts' },
  youAreAt: { en: 'You are at pad {pad}, {level}.', hi: 'आप पैड {pad}, {level} पर हैं।', in: 'shared/place/words.ts' },
  plannedFor: { en: '{tag} is planned for pad {pad}, {level}.', hi: '{tag} का प्लान पैड {pad}, {level} पर है।', in: 'shared/unit/words.ts' },
  placeShort: { en: 'Place: pad {pad}, {level}', hi: 'जगह: पैड {pad}, {level}', in: 'shared/place/words.ts' },
  noLine: { en: 'No order line has this model or serial.', hi: 'किसी ऑर्डर लाइन में यह मॉडल या सीरियल नहीं है।', in: 'shared/unit/words.ts' },
  nothingMatched: { en: 'Nothing was matched.', hi: 'कुछ भी मिलाया नहीं गया।', in: 'shared/unit/words.ts' },
  lastHidden: { en: 'Last characters hidden.', hi: 'आख़िरी अक्षर ढके हैं।', in: 'shared/unit/words.ts' },
  hiddenNext: { en: 'Move what covers the plate. Take the photo again.', hi: 'प्लेट के ऊपर जो भी है, उसे हटाएँ। फ़ोटो फिर से लें।', in: 'shared/unit/words.ts' },
  noSheet: { en: 'No floor sheet is in this photo.', hi: 'इस फ़ोटो में फ़्लोर शीट नहीं है।', in: 'shared/place/words.ts' },
  noSheetNext: { en: 'Bring the printed floor sheet into the photo. Take the photo again.', hi: 'छपी फ़्लोर शीट को फ़ोटो में लाएँ। फ़ोटो फिर से लें।', in: 'shared/place/words.ts' },
  neededBy: { en: 'Needed by: {activity}', hi: 'इसकी ज़रूरत: {activity}', in: 'shared/unit/words.ts' },
  modelDiffers: { en: 'model differs at the {nth} character', hi: 'मॉडल {nth} अक्षर पर अलग है', in: 'shared/unit/words.ts' },

  // What the comparison names: a plate, an order line, and the tick and the cross at the end of a line
  plate: { en: 'Plate', hi: 'प्लेट', in: 'web/src/ui/unit/PlateCompare.tsx' },
  orderLineName: { en: 'Order line', hi: 'ऑर्डर लाइन', in: 'web/src/ui/unit/PlateCompare.tsx' },
  matches: { en: 'matches', hi: 'मेल खाता है', in: 'web/src/ui/unit/AnswerHead.tsx' },
  differs: { en: 'does not match', hi: 'मेल नहीं खाता', in: 'web/src/ui/unit/AnswerHead.tsx' },
  /** The row that names where a unit stands and where it is not planned: a proposal's words. */
  wrongLocation: { en: 'Wrong location', hi: 'ग़लत जगह', in: 'web/src/ui/unit/rows.ts' },

  // The mark of an answer: the name of the level, or of the struck plate, that a screen reader hears
  markRight: { en: 'Level: the unit is where it is planned', hi: 'लेवल: यूनिट अपनी तय जगह पर है', in: 'web/src/ui/unit/AnswerHead.tsx' },
  markElsewhere: { en: 'Level: the unit is not where it is planned', hi: 'लेवल: यूनिट अपनी तय जगह पर नहीं है', in: 'web/src/ui/unit/AnswerHead.tsx' },
  markNoOrder: { en: 'Level: no order for this unit', hi: 'लेवल: इस यूनिट का कोई ऑर्डर नहीं', in: 'web/src/ui/unit/AnswerHead.tsx' },
  markNoPlate: { en: 'Plate cannot be read', hi: 'प्लेट पढ़ी नहीं जा सकी', in: 'web/src/ui/unit/AnswerHead.tsx' },
  markCannot: { en: 'Level: no reading', hi: 'लेवल: कोई रीडिंग नहीं', in: 'web/src/ui/unit/AnswerHead.tsx' },
  /** What the pad drawing of an answer is named: the sheet, the pad the unit stands on and where the aim mark is. */
  drawingRight: { en: 'Floor sheet {sheet}. The unit stands on pad {pad}; the aim mark is on it.', hi: 'फ़्लोर शीट {sheet}। यूनिट पैड {pad} पर है; निशाना उसी पर है।', in: 'web/src/ui/unit/UnitSheet.tsx' },
  drawingElsewhere: {
    en: 'Floor sheet {sheet}. The unit stands on pad {pad}; it is planned on pad {planned}, sheet {plannedSheet}.',
    hi: 'फ़्लोर शीट {sheet}। यूनिट पैड {pad} पर है; वह पैड {planned}, शीट {plannedSheet} पर तय है।',
    in: 'web/src/ui/unit/UnitSheet.tsx',
  },
  /** The title block of an answer when the place names no room. */
  unitCheck: { en: 'Unit check', hi: 'यूनिट की जाँच', in: 'shared/unit/words.ts' },

  // The word of each pictogram that leads a planned row (a screen reader hears it; the row says no word)
  rowPad: { en: 'Pad', hi: 'पैड', in: 'web/src/ui/unit/rows.ts' },
  rowHere: { en: 'Here', hi: 'यहाँ', in: 'web/src/ui/unit/rows.ts' },
  rowPlanned: { en: 'Planned', hi: 'तय जगह', in: 'web/src/ui/unit/rows.ts' },
  rowPlannedHere: { en: 'Planned', hi: 'यहाँ तय', in: 'web/src/ui/unit/rows.ts' },
  rowNeeded: { en: 'Needed', hi: 'ज़रूरत', in: 'web/src/ui/unit/rows.ts' },
  rowProposed: { en: 'Proposed', hi: 'प्रस्ताव', in: 'web/src/ui/unit/rows.ts' },
  rowSerial: { en: 'Serial', hi: 'सीरियल', in: 'web/src/ui/unit/rows.ts' },
  /** The lines of the Details sheet that say how an answer was made. */
  plateReadBy: { en: 'Plate read by {model}', hi: 'प्लेट {model} ने पढ़ी', in: 'shared/unit/words.ts' },
  comparedInCode: { en: 'Compared in code, character for character', hi: 'कोड में मिलान, अक्षर-दर-अक्षर', in: 'shared/unit/words.ts' },

  // The proposals and the keys of the title block
  deliveryIssue: {
    en: 'Proposed for Amber: delivery issue on {d}, wrong location. Waiting for a person.',
    hi: 'Amber के लिए प्रस्ताव: डिलीवरी {d} पर इश्यू, ग़लत लोकेशन। इंसान का इंतज़ार।',
    in: 'shared/unit/words.ts',
  },
  dropoffConfirmed: { en: 'Delivery {d}: drop-off location confirmed.', hi: 'डिलीवरी {d}: ड्रॉप-ऑफ़ की जगह कन्फ़र्म।', in: 'shared/unit/words.ts' },
  waiting: { en: 'Waiting for a person.', hi: 'इंसान के फ़ैसले का इंतज़ार।', in: 'shared/unit/words.ts' },
  notRight: { en: 'Not right', hi: 'सही नहीं', in: 'shared/unit/words.ts' },
  /** The one key of On no order. */
  tellProcurement: { en: 'Tell procurement', hi: 'प्रोक्योरमेंट को बताएँ', in: 'shared/unit/words.ts' },
  retake: { en: 'Retake', hi: 'दोबारा लें', in: 'shared/unit/words.ts' },
  tryAgain: { en: 'Try again', hi: 'फिर कोशिश करें', in: 'shared/words.ts' },

  // The scoreboard
  boardTitle: { en: 'Same sealed cases, three builds.', hi: 'वही सील किए केस, तीन बिल्ड।', in: 'eval/core/words.ts' },
  /** The line under the title: what the pictures are. `{scale}` is the table model's scale (the floor sheet's, 50). */
  boardRest: { en: 'The pictures are of a 1:{scale} table model and of the virtual site. No real site.', hi: 'तस्वीरें 1:{scale} के टेबल मॉडल और वर्चुअल साइट की हैं। असली साइट की कोई नहीं।', in: 'eval/core/words.ts' },
  measure: { en: 'Measure', hi: 'माप', in: 'eval/core/words.ts' },
  notMeasured: { en: 'not measured yet', hi: 'अभी मापा नहीं गया', in: 'eval/core/words.ts' },
  couldNotBeAsked: { en: 'Could not be asked', hi: 'पूछा नहीं जा सका', in: 'eval/core/words.ts' },
  notRun: { en: 'Not run', hi: 'चलाया नहीं गया', in: 'eval/core/words.ts' },
  rowStillsCannot: { en: 'Table stills, {cannot}', hi: 'टेबल की फ़ोटो, {cannot}', in: 'eval/core/words.ts' },
  boardModel: { en: 'Model: {model}. Each model-scored case was run once.', hi: 'मॉडल: {model}। मॉडल से जाँचा गया हर केस एक बार चलाया गया।', in: 'eval/core/words.ts' },
  structurePublic: {
    en: 'The structure pictures were public before the seal. For them, sealed means not run.',
    hi: 'स्ट्रक्चर की तस्वीरें सील से पहले सबके सामने थीं। उनके लिए सील का मतलब है कि वे चलाई नहीं गईं।',
    in: 'eval/core/words.ts',
  },
  loose: { en: 'A small set bounds the true rate only loosely.', hi: 'छोटा सेट असली दर की सीमा ढीली ही बताता है।', in: 'eval/core/words.ts' },
  sealed: { en: 'Cases sealed {date}', hi: 'केस {date} को सील हुए', in: 'eval/core/words.ts' },
  hash: { en: 'SHA-256 {hash}', hi: 'SHA-256 {hash}', in: 'eval/core/words.ts' },
} as const satisfies Record<string, Pin>;

export const S = {
  // the records page: one schedule of order lines (`.mx` is the screen's own class)
  schedule: 'table.rec',
  /** A real row; the ruled empty rows to the foot of the sheet are `.gz` and hidden from a screen reader. */
  scheduleRow: 'table.rec tbody tr:not(.gz)',
  columnHead: 'table.rec thead th',
  rowHead: 'th[scope="row"]',
  cell: 'td',
  /** The lettered figures of a cell: the order and its line, the delivery and its day. */
  fig: '.fig',
  /** An empty tag with the red-pen cross: a record that is not there. */
  tagNone: '.mx .tag-none',
  /** A tick: a record that is there and has no figure to show. */
  tickOk: '.mx .ok',
  /** A bare cross: no schedule activity names the unit. */
  crossNo: '.mx .no',
  /** The buyer's own status word of a submittal that is not approved, in English. */
  status: '.rec-status',
  paragraph: 'p',

  // the page before the camera, and the camera view
  unitStart: '.page.s6',
  /** The sheet's mark at poster size. */
  sheetMark: '.t-mark',
  /** The drawing of the pad or of the floor sheet. */
  padDrawing: 'svg.fsheet',

  // the unit answers
  /** The head of an answer; its `data-outcome` is the outcome's own word, or the plate's status for a check with no outcome. */
  answerTop: '.u-top[data-outcome]',
  /** The spirit level, or the struck plate, that marks the answer. */
  answerMark: '.u-mark',
  /** The halves of the answer's two lines, broken at the comma; a one-part answer has none. */
  answerLine: '.t-answer .l',
  /** The half of the answer that names the fault, in red pen; `redPenBroken` is the broken underline of 'cannot tell'. */
  redPen: '.t-answer .pu',
  redPenBroken: '.t-answer .pu--cj',
  /** The plate against the order line: the whole comparison, the label above each strip and the mark that ends an order line. */
  comparison: '.pv',
  compareLabel: '.pv-l',
  compareEnd: '.pv-e',
  /** A cell of a strip. */
  charCell: 'i',
  /** The comparator row under the plate's serial: a broken tick where a character is hidden, a red cross where it differs. */
  comparatorHidden: '.cmp .is-hid',
  comparatorDiff: '.cmp .is-diff',
  /** The sentence of a reason that a picture carries, said to a screen reader only. */
  hiddenText: 'p.sr',
  /** The one press to the Details sheet. */
  details: '.u-details',
  /** One ruled row of what is planned, its pictogram's word, the sentence it stands for, the cross or tick that ends it and the red arrow. */
  plannedRow: 'dl.u-rows > div',
  rowLabel: 'dt.lab',
  rowName: 'dt .sr',
  rowValue: 'dd.val',
  rowSaid: 'dd .sr',
  rowEnd: 'dd .end',
  rowArrow: 'dt .rarr',
  /** Words in red pen with a red underline: a fault named. */
  pen: '.pen',
  /** A serial or a model as ruled cells, one cell a character. */
  chars: '.chars',
  /** The comparator row under a serial. */
  compare: '.cmp',
  /** A cell where the plate and the order line differ. */
  diffCell: '.chars .is-diff',
  /** A cell the reader could not see: hatched, with no letter. */
  hiddenCell: '.chars .is-hid',
  /** What is planned, as ruled rows led by pictograms. */
  plannedRows: 'dl.u-rows',
  /** A reason line under the answer. */
  why: '.u-why',

  // the scoreboard
  /** The board's one heading and the line under it (web/src/ui/Scoreboard.tsx); the sheet's title block carries no heading of its own. */
  boardLead: 'h1.sb-lead',
  boardRest: 'p.sb-rest',
  boardTable: 'table.sb-table',
  boardBuild: 'thead th[data-build]',
  boardRow: 'tbody tr[data-row]',
  boardCell: 'tbody td[data-cell]',
  boardDash: 'b[aria-hidden="true"]',
  under: '.sb-under',
  underLine: '.sb-under p',
  seal: 'p.sb-seal',
  sealPart: 'p.sb-seal > span',
  /** The small line under a build's name: the day it was committed. */
  small: '.sb-q',
} as const;
