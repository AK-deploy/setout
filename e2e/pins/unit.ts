/**
 * The words and selectors of the buyer's records (`/records/:project`), the unit pages (`/units/:project/:sheet`, `/unit/:id`) and
 * the scoreboard (`/scoreboard`) that the shared pins do not hold. Written by reading the finished code:
 * `web/src/ui/unit/` (Records, recordData, UnitsLive, UnitCheck, UnitAnswer, UnitNoMatch, UnitPlace, parts, Decide),
 * `web/src/ui/Scoreboard.tsx`, `eval/core/words.ts`, `shared/unit/words.ts`, `shared/place/words.ts`, `shared/records.ts`.
 *
 * Where the finished code differs from the task as first written, the code is followed:
 * - the scoreboard's title is "Same sealed cases, three builds." (three builds, no "The");
 * - the records page does not write "Required on Job (ROJ)" in full: the submittal cell says "ROJ 14 Dec", so only "ROJ" is pinned;
 * - the page before the camera (`/units/...`) shows the room in English in both languages and has no "Sample data" line until the camera is on;
 * - a hash on the scoreboard is shown whole, not shortened.
 */
import type { Pin } from '../words';

export const W = {
  // The sample job
  projectName: { en: 'Plant building, sample job', hi: 'Plant building, sample job', in: 'examples/plant-building/job.json' },
  /** The room of the seeded checks: the place's own room, which has its Hindi name. */
  room: { en: 'Level 3 plant room', hi: 'लेवल 3 प्लांट रूम', in: 'examples/plant-building/job.json' },
  /** The room on the page before the camera: the sheet's `floor.room`, which the page writes in English in both languages. */
  roomBeforeCamera: { en: 'Level 3 plant room', hi: 'Level 3 plant room', in: 'examples/plant-building/job.json' },
  level: { en: 'Level {n}', hi: 'लेवल {n}', in: 'shared/types.ts' },

  // The records page
  link: { en: '{o} order lines, {l} linked to a delivery, {n} with no delivery', hi: '{o} ऑर्डर लाइन, {l} डिलीवरी से जुड़ी, {n} बिना डिलीवरी', in: 'web/src/ui/unit/recordData.ts' },
  pads: { en: '{n} units with no planned pad', hi: '{n} यूनिट का पैड तय नहीं', in: 'web/src/ui/unit/recordData.ts' },
  noDelivery: { en: 'No delivery', hi: 'डिलीवरी नहीं', in: 'web/src/ui/unit/recordData.ts' },
  noPad: { en: 'No planned pad', hi: 'पैड तय नहीं', in: 'web/src/ui/unit/recordData.ts' },
  noSubmittal: { en: 'No submittal', hi: 'सबमिटल नहीं', in: 'web/src/ui/unit/recordData.ts' },
  noActivity: { en: 'No schedule activity', hi: 'शेड्यूल एक्टिविटी नहीं', in: 'web/src/ui/unit/recordData.ts' },
  orders: { en: 'Order lines', hi: 'ऑर्डर लाइन', in: 'web/src/ui/unit/recordData.ts' },
  deliveries: { en: 'Deliveries', hi: 'डिलीवरी', in: 'web/src/ui/unit/recordData.ts' },
  activities: { en: 'Schedule activities', hi: 'शेड्यूल एक्टिविटी', in: 'web/src/ui/unit/recordData.ts' },
  units: { en: 'Equipment with planned pad', hi: 'इक्विपमेंट और तय पैड', in: 'web/src/ui/unit/recordData.ts' },
  showAll: { en: 'Show all {n}', hi: 'सभी {n} दिखाएँ', in: 'web/src/ui/unit/recordData.ts' },
  loadSample: { en: 'Load the sample job', hi: 'सैंपल जॉब खोलें', in: 'web/src/ui/unit/recordData.ts' },
  /** An order line as the buyer writes it ('PO 1045 line 3'), and in Hindi the product's own form ('PO 1045 लाइन 3'). */
  orderLineOf: { en: '{po} line {n}', hi: '{po} लाइन {n}', in: 'shared/records.ts' },
  /** The buyer's own labels: Latin in both languages. */
  dropoffLocation: { en: 'Dropoff Location', hi: 'Dropoff Location', in: 'shared/records.ts' },
  submittalLabel: { en: 'Submittal', hi: 'Submittal', in: 'shared/records.ts' },
  p6Activity: { en: 'P6 activity', hi: 'P6 activity', in: 'shared/records.ts' },
  /** The submittal cell: 'approved, revision B. ROJ 14 Dec'. */
  roj: { en: 'ROJ', hi: 'ROJ', in: 'web/src/ui/unit/recordData.ts' },
  /** The server's sentence for a project that carries no records (the page shows it as it is, marked English). */
  noRecords: { en: 'This project carries no records. Send them with the question.', hi: 'This project carries no records. Send them with the question.', in: 'server/photo/route.ts' },

  // The page before the camera
  startCamera: { en: 'Start camera', hi: 'कैमरा शुरू करें', in: 'web/src/ui/capture/words.ts' },
  willNotLook: { en: 'A check will not look at the picture.', hi: 'जाँच में तस्वीर को कोई नहीं देखेगा।', in: 'web/src/ui/capture/words.ts' },
  checkThisUnit: { en: 'Check this unit', hi: 'यह यूनिट जाँचें', in: 'shared/unit/words.ts' },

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

  // The sentences after the answer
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

  // What the plate check shows
  serialRead: { en: 'Serial read', hi: 'पढ़ा सीरियल', in: 'shared/unit/words.ts' },
  modelRead: { en: 'Model read', hi: 'पढ़ा मॉडल', in: 'shared/unit/words.ts' },
  orderLine: { en: 'Order line', hi: 'ऑर्डर लाइन', in: 'shared/unit/words.ts' },
  nearestHead: { en: 'Nearest order lines', hi: 'सबसे पास की ऑर्डर लाइनें', in: 'shared/unit/words.ts' },
  modelDiffers: { en: 'model differs at the {nth} character', hi: 'मॉडल {nth} अक्षर पर अलग है', in: 'shared/unit/words.ts' },
  plannedHere: { en: 'Planned here', hi: 'यहाँ का प्लान', in: 'shared/unit/words.ts' },
  plateReadBy: { en: 'Plate read by {model}', hi: 'प्लेट {model} ने पढ़ी', in: 'shared/unit/words.ts' },
  comparedInCode: { en: 'Compared in code, character for character', hi: 'कोड में मिलान, अक्षर-दर-अक्षर', in: 'shared/unit/words.ts' },
  basisShort: { en: 'Place from the sheet’s code', hi: 'जगह शीट के कोड से', in: 'shared/place/words.ts' },
  tableNotice: {
    en: 'This case runs on a table: a floor sheet at 1:50 and boxes with printed sample plates. The records are sample data. We have not photographed a real plant room.',
    hi: 'This case runs on a table: a floor sheet at 1:50 and boxes with printed sample plates. The records are sample data. We have not photographed a real plant room.',
    in: 'shared/unit/words.ts',
  },

  // The proposals and the two decisions of the foot band
  deliveryIssue: {
    en: 'Proposed for Amber: delivery issue on {d}, wrong location. Waiting for a person.',
    hi: 'Amber के लिए प्रस्ताव: डिलीवरी {d} पर इश्यू, ग़लत लोकेशन। इंसान का इंतज़ार।',
    in: 'shared/unit/words.ts',
  },
  dropoffConfirmed: { en: 'Delivery {d}: drop-off location confirmed.', hi: 'डिलीवरी {d}: ड्रॉप-ऑफ़ की जगह कन्फ़र्म।', in: 'shared/unit/words.ts' },
  waiting: { en: 'Waiting for a person.', hi: 'इंसान के फ़ैसले का इंतज़ार।', in: 'shared/unit/words.ts' },
  notRight: { en: 'Not right', hi: 'सही नहीं', in: 'shared/unit/words.ts' },
  tellProcurement: { en: 'Tell procurement', hi: 'प्रोक्योरमेंट को बताएँ', in: 'shared/unit/words.ts' },
  retake: { en: 'Retake', hi: 'दोबारा लें', in: 'shared/unit/words.ts' },
  tryAgain: { en: 'Try again', hi: 'फिर कोशिश करें', in: 'shared/unit/words.ts' },

  // The scoreboard
  boardTitle: { en: 'Same sealed cases, three builds.', hi: 'वही सील किए केस, तीन बिल्ड।', in: 'eval/core/words.ts' },
  boardRest: {
    en: 'The pictures are a 1:{scale} table model and pictures drawn by code. No real site.',
    hi: 'तस्वीरें 1:{scale} के टेबल मॉडल की हैं और कोड से बनी हैं। कोई असली साइट नहीं।',
    in: 'eval/core/words.ts',
  },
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
  // the records page
  recordSection: '.rc-t',
  recordTitle: '.rc-t-head h2',
  recordCount: '.rc-t-head b',
  table: 'table.tbl',
  bodyRow: 'tbody tr',
  rowHead: 'tbody tr > th',
  cell: 'td',
  columnHead: 'thead th',
  unlinked: '.rc-unl',
  unlinkedHead: '.rc-unl h2',
  unlinkedCount: '.rc-unl h2 b',
  unlinkedIds: '.rc-unl p',
  sample: '.rc-sample',

  // the unit pages
  unitPage: '.un-page[data-outcome]',
  chars: '.un-chars',
  hiddenCell: '.un-no',
  basis: 'ul.un-b li',
  strong: 'p.un-strong',
  noteRow: 'tr.note td',
  cannotReadTable: 'table[data-status]',
  diff: '.un-diff',
  english: 'span[lang="en"]',
  plannedList: 'dl.un-dl',
  plateFigure: 'figure',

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
  small: '.q',
} as const;
