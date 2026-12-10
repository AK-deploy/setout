/**
 * The words and selectors of the project screens: the new project (`/new`, the drawing is the form: a figure a bay, a column to
 * press for a QR sheet), the QR sheets page (`/sheets/:project`), the printed QR sheet and the floor sheet, and the page a sheet's
 * code opens. Written against the finished pages (`web/src/ui/NewProject.tsx`, `setup/*`, `draw/plan-figures.ts`,
 * `draw/frame-figures.ts`, `Sheets.tsx`), which are one markup at every width.
 *
 * Where the finished code differs from the task as first written, the code is followed: the first step is the drawing (the plan,
 * the section, the column and the beam, every value a figure on it) and the second step (`/new?step=sheets`) is the plan with its
 * columns to press, the schedule of the sheets and what stands today; the printed sheet is lettered `100 mm` under its bar and
 * the floor sheet carries no bar; the bay figures of step two are lettered, not fields. The drawing reader has no words of its own: its keys
 * (`readDrawing`, `sample`, `sampleName`), the sentence a screen reader hears on the hatched read key (`noModel`) and the name of
 * a figure in doubt (`checkFigure`) are pinned here, and a reading is read off the figures (`S.figure`, `S.unsure`, `figureOf`,
 * `gradeOf`) and the open chain.
 */
import type { Pin } from '../words';

const WORDS = 'web/src/ui/setup/words.ts';
const S8 = 'web/src/ui/setup/s8-words.ts';
const SHEETS = 'web/src/ui/Sheets.tsx';
const SHEET = 'web/src/ui/setup/sheet.ts';
const PLAN = 'web/src/ui/draw/plan-figures.ts';
const FRAME = 'web/src/ui/draw/frame-figures.ts';
const SHARED = 'shared/words.ts';

export const W = {
  // the new project: the names of its parts and its keys
  title: { en: 'New project', hi: 'नया प्रोजेक्ट', in: WORDS },
  name: { en: 'Project name', hi: 'प्रोजेक्ट का नाम', in: WORDS },
  place: { en: 'Place', hi: 'जगह', in: WORDS },
  sheetsTitle: { en: 'QR sheets', hi: 'QR शीट', in: WORDS },
  plan: { en: 'Plan', hi: 'प्लान', in: S8 },
  section: { en: 'Section', hi: 'सेक्शन', in: S8 },
  columnTitle: { en: 'Column', hi: 'कॉलम', in: S8 },
  beam: { en: 'Beam', hi: 'बीम', in: S8 },
  readDrawing: { en: 'Read a drawing', hi: 'ड्रॉइंग से भरें', in: S8 },
  sample: { en: 'Sample', hi: 'सैंपल', in: S8 },
  /** The sample key's name for a screen reader. */
  sampleName: { en: 'Get a sample drawing', hi: 'सैंपल ड्रॉइंग लें', in: S8 },
  /** Heard on the hatched read key when no model is connected (its description), never seen. */
  noModel: { en: 'No AI model is connected: type the values in.', hi: 'कोई AI मॉडल नहीं जुड़ा है: वैल्यू टाइप करें।', in: S8 },
  placeSheets: { en: 'Place QR sheets', hi: 'QR शीट लगाएँ', in: S8 },
  saveKey: { en: 'Save', hi: 'सेव करें', in: S8 },
  checkFigure: { en: 'Check this figure', hi: 'यह आँकड़ा जाँचें', in: S8 },
  /** The mark cell of the title block: the unit of every figure, heard as these words. */
  mmName: { en: 'All sizes in millimetres', hi: 'सभी नाप मिलीमीटर में', in: S8 },

  // the figures' own buttons: a bay is added at the end of a string, the last bay is taken off, a storey is added or taken off
  /** The numbered string's plus; `{last}` is the number of the last grid line. */
  addBay: { en: 'Add a bay, grid 1 to {last}', hi: 'बे जोड़ें, ग्रिड 1 से {last}', in: PLAN },
  /** The lettered string's plus; `{last}` is the letter of the last grid line. */
  addBayZ: { en: 'Add a bay, grid A to {last}', hi: 'बे जोड़ें, ग्रिड A से {last}', in: PLAN },
  addStorey: { en: 'Add a storey', hi: 'एक मंज़िल जोड़ें', in: FRAME },
  removeStorey: { en: 'Remove the top storey', hi: 'ऊपर की मंज़िल हटाएँ', in: FRAME },

  // step two: a column to press, its sheet, where the sheet stands
  column: { en: 'Column {grid}', hi: 'कॉलम {grid}', in: PLAN },
  columnPress: { en: 'Column {grid}, press to place a QR sheet', hi: 'कॉलम {grid}, QR शीट लगाने के लिए दबाएँ', in: PLAN },
  columnPlaced: { en: 'Column {grid}, QR sheet {sheet}, press to remove', hi: 'कॉलम {grid}, QR शीट {sheet}, हटाने के लिए दबाएँ', in: PLAN },
  /** The name of a schedule row's column mark. */
  onColumn: { en: 'on column {grid}', hi: 'कॉलम {grid} पर', in: S8 },
  face: { en: 'Face', hi: 'फ़ेस', in: WORDS },
  height: { en: 'Height', hi: 'ऊँचाई', in: WORDS },
  rightFace: { en: 'Right face', hi: 'दायाँ फ़ेस', in: WORDS },
  rearFace: { en: 'Rear face', hi: 'पीछे का फ़ेस', in: WORDS },

  // what stands today
  today: { en: 'What stands today', hi: 'आज क्या खड़ा है', in: WORDS },
  cast: { en: 'Storeys cast', hi: 'ढली हुई मंज़िलें', in: WORDS },
  brick: { en: 'Storeys with brickwork', hi: 'ईंट के काम वाली मंज़िलें', in: WORDS },
  edge: { en: 'Edge protection', hi: 'किनारे की रेलिंग', in: WORDS },
  scaffold: { en: 'Scaffold', hi: 'मचान', in: WORDS },
  up: { en: 'Up', hi: 'लगी है', in: WORDS },
  none: { en: 'None', hi: 'नहीं है', in: WORDS },
  columnsAbove: { en: 'Columns of the next storey are cast', hi: 'अगली मंज़िल के कॉलम ढल चुके हैं', in: WORDS },
  /**
   * The sentence `validateSpec` throws for a bay that cannot be one. The page now stops a bay outside 1.5 to 12 m at its figure
   * (`is-wrong`) and opens step two only when every bay is in range, so this sentence is not reached by typing figures; it stays
   * for the product's own rule.
   */
  bayError: { en: '{what} must be between {min} and {max} m', hi: '{what} must be between {min} and {max} m', in: 'shared/frame.ts' },

  // the QR sheets page: the title block, the notice, the captions, the one key
  count: { en: '{n} sheets', hi: '{n} शीट', in: SHEETS },
  print: { en: 'Print', hi: 'प्रिंट', in: SHEETS },
  local: { en: 'These codes point to this computer; a phone cannot open them.', hi: 'ये कोड इसी कंप्यूटर पर खुलते हैं; फ़ोन इन्हें नहीं खोल सकता।', in: SHEETS },
  /** The name of the link round a sheet as it prints: an upright or a desk sheet, and a floor sheet. */
  sheetLink: { en: 'Sheet {id} as it prints', hi: 'शीट {id}, जैसी छपेगी', in: SHEETS },
  floorLink: { en: 'Floor sheet {id} as it prints', hi: 'फ़्लोर शीट {id}, जैसी छपेगी', in: SHEETS },
  /** The scale bar's name under a desk sheet (1 to 100) and under a floor sheet (1 to 50). */
  scaleOne: { en: 'Scale 1 to {n}', hi: 'स्केल 1:{n}', in: SHEETS },
  /** Where the desk sheet goes, as its caption says it; the upright sheets say "column A1" in both languages. */
  deskWhere: { en: 'desk sheet, 1:100', hi: 'डेस्क शीट, 1:100', in: SHEET },

  // the printed sheet
  wayUp: { en: 'This way up', hi: 'यह सिरा ऊपर', in: SHEET },
  fix: { en: 'Fix it here', hi: 'यहाँ लगाएँ', in: SHEET },
  /** The label of the printed code: English on the QR sheet, in the page's language on the floor sheet. */
  code: { en: 'QR code, {mm} mm', hi: 'QR कोड, {mm} mm', in: 'web/src/ui/setup/A4Sheet.tsx|web/src/ui/setup/FloorSheet.tsx' },
  /** The bar under the printed QR sheet is lettered with its length, a figure in both languages. */
  barLetter: { en: '{n} mm', hi: '{n} mm', in: 'web/src/ui/setup/A4Sheet.tsx' },

  // the page a sheet's code opens
  startCamera: { en: 'Start camera', hi: 'कैमरा शुरू करें', in: 'web/src/ui/capture/words.ts' },

  // the dimension chain of an open string, under the plan (the drawing reader's tests read it)
  short: { en: '{n} short', hi: '{n} कम', in: SHARED },
  chainAria: { en: 'Dimension chain: {bays}', hi: 'नाप की कड़ी: {bays}', in: SHARED },
  chainOverall: { en: 'overall {n}', hi: 'कुल {n}', in: SHARED },
} as const satisfies Record<string, Pin>;

export const S = {
  // the new project: the name, the keys that read a drawing, the three steps, the figures
  nameInput: 'input#np-name',
  placeInput: 'input#np-place',
  keys: '.np-keys',
  fileInput: 'input[type="file"]',
  steps: 'ol.steps > li',
  /** The red line that crosses the drawing while a reading is awaited and when it has come. */
  scan: 'i.scan',
  /** Any figure of the drawing: an input in a box that breaks a dimension string. */
  figure: 'input.figf',
  /** A figure the reader was unsure of, and a figure that cannot be right. */
  unsure: 'input.figf.is-unsure',
  wrong: 'input.figf.is-wrong',
  /** The plus and the minus of a string or of the section: found by their names (`W.addBay`, `W.addBayZ`, `W.addStorey`). */
  addBay: 'button.bayb.b-add',
  removeBay: 'button.bayb.b-rm',
  title: 'h2.t-title',

  // step two: the columns of the plan, the schedule of the sheets, what stands today
  columnButton: 'button.colb',
  schedule: 'ul.rows.sched',
  todayRows: 'ul.rows.today',
  nextTick: 'label.np-tick',

  // the QR sheets page: one `li` for every sheet, its link, its mark and its caption; the notice that the codes are this computer's
  sheetOne: '.sh-one',
  sheetGo: 'a.sh-go',
  sheetMark: '.sh-mark',
  sheetPlace: '.sh-name .t-title',
  localNotice: '.pr-local',

  // the printed pages: every sheet of the project is one `section.a4` of the print box (`.pr-print`); the floor sheet is `section.fs`.
  // The sheets on the screen are drawn on the desk and are not these.
  printBox: '.pr-print',
  printed: '.pr-print section.a4[data-sheet]',
  sheetId: '.qs-id',
  sheetWhere: '.qs-where [lang]',
  sheetCode: '.qs-code',
  sheetUp: '.qs-up',
  sheetFacts: '.qs-facts',
  sheetBar: 'svg.qs-bar',
  sheetBarFigure: 'p.qs-barfig',
  sheetLast: '.qs-last',
  floorSheet: '.pr-print section.fs[data-sheet]',
  floorCode: '.fs-code',
  floorMark: '.fs-mark',
  floorText: '.fs-text',
} as const;

/** The input of a figure by the value it belongs to: a bay or a bar figure with its place (`f-baysX-0`, `f-columnBars-2`), every other value alone (`f-slab`). */
export const figureOf = (key: string, index?: number): string => (index === undefined ? `#f-${key}` : `#f-${key}-${index}`);

/** The cell group of a grade (`concreteGrade`, `steelGrade`): its radios are the grades. */
export const gradeOf = (key: 'concreteGrade' | 'steelGrade'): string => `#f-${key}`;
