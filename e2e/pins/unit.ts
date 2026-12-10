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
 * - the scoreboard's title is "Same sealed cases, three builds." (three builds, no "The"); a hash on it is shown whole.
 */
import type { Pin } from '../words';

export const W = {
  // The sample job
  /** The job's name as the title block says it: the sample job has its own Hindi. */
  projectName: { en: 'Plant building, sample job', hi: 'प्लांट बिल्डिंग, सैंपल जॉब', in: 'shared/place/sheet.ts' },
  /** The room of the seeded checks: the place's own room, which has its Hindi name. */
  room: { en: 'Level 3 plant room', hi: 'लेवल 3 प्लांट रूम', in: 'examples/plant-building/job.json' },
  /** The room on the page before the camera: the sheet's `floor.room`, which the page writes in English in both languages. */
  roomBeforeCamera: { en: 'Level 3 plant room', hi: 'Level 3 plant room', in: 'examples/plant-building/job.json' },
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
