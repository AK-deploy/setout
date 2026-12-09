/**
 * The words and selectors of the project screens: a project typed in (`/new`), the sheets screen (`/sheets/:project`), the printed
 * QR sheet and the floor sheet, and the page a sheet's code opens. Written against the finished pages, which are drawn wide only.
 * Where the finished code differs from the task as first written, the code is followed: the first step is the values and the second
 * step is the plan of the bays (`?step=sheets`), the words of the bay error are the sentence of `validateSpec` in `shared/frame.ts`
 * (written there as `{what} must be between {min} and {max} m`), and the printed sheet carries both languages whatever the page says.
 */
import type { Pin } from '../words';

const WORDS = 'web/src/ui/setup/words.ts';
const SHEETS = 'web/src/ui/Sheets.tsx';
const SHEET = 'web/src/ui/setup/sheet.ts';

export const W = {
  // the form of a project
  save: { en: 'Save and get the QR sheets', hi: 'सेव करें और QR शीट लें', in: WORDS },
  name: { en: 'Project name', hi: 'प्रोजेक्ट का नाम', in: WORDS },
  place: { en: 'Place', hi: 'जगह', in: WORDS },
  next: { en: 'Where the QR sheets go', hi: 'QR शीट कहाँ लगेंगी', in: WORDS },
  back: { en: 'Back', hi: 'वापस', in: WORDS },
  link: { en: 'Anyone with a sheet’s link can open the model.', hi: 'जिसके पास शीट का लिंक है, वह मॉडल खोल सकता है।', in: WORDS },
  planAria: { en: 'Plan of the bays. Press a column to put a QR sheet on it.', hi: 'बे का प्लान। QR शीट लगाने के लिए कॉलम दबाएँ।', in: WORDS },
  column: { en: 'Column {grid}', hi: 'कॉलम {grid}', in: WORDS },
  face: { en: 'Face', hi: 'फ़ेस', in: WORDS },
  height: { en: 'Height', hi: 'ऊँचाई', in: WORDS },
  rightFace: { en: 'Right face', hi: 'दायाँ फ़ेस', in: WORDS },
  rearFace: { en: 'Rear face', hi: 'पीछे का फ़ेस', in: WORDS },
  baysXLong: { en: 'Bay widths along the numbered grid', hi: 'अंकों वाले ग्रिड की बे की चौड़ाई', in: WORDS },
  today: { en: 'What stands today', hi: 'आज क्या खड़ा है', in: WORDS },
  cast: { en: 'Storeys cast', hi: 'ढली हुई मंज़िलें', in: WORDS },
  brick: { en: 'Storeys with brickwork', hi: 'ईंट के काम वाली मंज़िलें', in: WORDS },
  edge: { en: 'Edge protection', hi: 'किनारे की रेलिंग', in: WORDS },
  scaffold: { en: 'Scaffold', hi: 'मचान', in: WORDS },
  up: { en: 'Up', hi: 'लगी है', in: WORDS },
  of: { en: '{n} of {total}', hi: '{total} में से {n}', in: WORDS },
  /** The sentence `validateSpec` throws for a bay that cannot be one, shown as the page's alert. English in both languages. */
  bayError: { en: '{what} must be between {min} and {max} m', hi: '{what} must be between {min} and {max} m', in: 'shared/frame.ts' },

  // the sheets screen
  count: { en: '{n} sheets', hi: '{n} शीट', in: SHEET },
  fit: { en: 'Print at 100%, not fit to page.', hi: '100% पर प्रिंट करें, पेज में फ़िट पर नहीं।', in: SHEETS },
  local: { en: 'These codes point to this computer; a phone cannot open them.', hi: 'ये कोड इसी कंप्यूटर पर खुलते हैं; फ़ोन इन्हें नहीं खोल सकता।', in: SHEETS },
  previewOf: { en: 'Preview of sheet {id}', hi: 'शीट {id} का प्रीव्यू', in: SHEETS },
  notToScale: { en: 'The preview is not to scale.', hi: 'प्रीव्यू पैमाने पर नहीं है।', in: SHEETS },
  printAll: { en: 'Print all {n}', hi: 'सभी {n} प्रिंट करें', in: SHEETS },
  printOne: { en: 'Print this one', hi: 'यही प्रिंट करें', in: SHEETS },

  // the printed sheet
  wayUp: { en: 'This way up', hi: 'यह सिरा ऊपर', in: SHEET },
  fix: { en: 'Fix it here', hi: 'यहाँ लगाएँ', in: SHEET },
  bar: { en: 'Print at 100%. This bar must measure 100 mm.', hi: '100% पर प्रिंट करें। यह पट्टी 100 mm होनी चाहिए।', in: SHEET },
  /** The label of the printed code: English on the QR sheet, in the page's language on the floor sheet. */
  code: { en: 'QR code, {mm} mm', hi: 'QR कोड, {mm} mm', in: 'web/src/ui/setup/A4Sheet.tsx|web/src/ui/setup/FloorSheet.tsx' },

  // the page a sheet's code opens
  startCamera: { en: 'Start camera', hi: 'कैमरा शुरू करें', in: 'web/src/ui/capture/words.ts' },
} as const satisfies Record<string, Pin>;

export const S = {
  // the thirteen values of the first step: the input of each row, by its key
  inBaysX: '.rd-row[data-key="baysX"] input',
  inBaysZ: '.rd-row[data-key="baysZ"] input',
  inStoreys: '.rd-row[data-key="storeys"] input',
  inStoreyHeight: '.rd-row[data-key="storeyHeight"] input',
  inPlinth: '.rd-row[data-key="plinth"] input',
  inColumnX: '.rd-row[data-key="columnX"] input',
  inColumnZ: '.rd-row[data-key="columnZ"] input',
  inBeamWidth: '.rd-row[data-key="beamWidth"] input',
  inBeamDepth: '.rd-row[data-key="beamDepth"] input',
  inSlab: '.rd-row[data-key="slab"] input',
  inConcreteGrade: '.rd-row[data-key="concreteGrade"] input',
  inSteelGrade: '.rd-row[data-key="steelGrade"] input',
  inColumnBars: '.rd-row[data-key="columnBars"] input',

  // the second step: the plan of the bays, one row for every sheet, what stands today
  planTitle: 'h2.pj-title',
  sideTitle: 'h2.pj-side-title',
  sheetForm: '.pj-sheet',

  // the sheets screen
  sheetRow: 'a.pr-row',
  rowId: '.pr-row b',
  localNotice: '.pr-local',
  previewNote: 'p.pr-note',
  printBox: '.pr-print',

  // the printed pages: every sheet of the project is one `section.a4`; the floor sheet is `section.fs`
  printed: 'section.a4[data-sheet]',
  sheetCode: '.qs-code',
  sheetUp: '.qs-up',
  sheetFacts: '.qs-facts',
  sheetBar: 'svg.qs-bar',
  sheetBarLine: '.qs-barline',
  sheetLast: '.qs-last',
  floorSheet: 'section.fs[data-sheet]',
  floorCode: '.fs-code',
} as const;
