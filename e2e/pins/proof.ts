import type { Pin } from '../words';

/**
 * The words and selectors of the printed record of one check (`CheckRecord`, mounted for print on `/checks/:id`) that
 * `proof.e2e.ts` asserts before it writes the second PDF. Written against the finished code (S-10): where it differs from the task as
 * first written, the code is followed:
 *  - the record has no closing sentence and no band of limits under the picture; the one place the paper says how the outlines
 *    were placed is a row of its facts (`placementLine` of `web/src/ui/setup/record.ts`: "Placement", then the sentence);
 *  - the count is `p.ck-answer`, the line under it `p.ck-rest`, and the plate of a row is the kit's `Plate` with a kind
 *    (`.plate--nb`, or `.plate--cj` for "Cannot judge");
 *  - the shortened hashes are `hashMid` of `web/src/ui/setup/record.ts` (the first twelve and the last twelve characters with an
 *    ellipsis between), not the whole hash of the reference page;
 *  - the fifth column is headed "A person decided" and each cell is `decisionWords` ("Confirmed, 14:05" or "Not decided");
 *  - the name "Setout" is printed as the page title (the browser's print header), which the kit's `usePageTitle` ends with the name.
 */

const RECORD = 'web/src/ui/setup/CheckRecord.tsx';
const RECORD_WORDS = 'web/src/ui/setup/record.ts';

export const W = {
  recordTitle: { en: 'Record of one check', hi: 'एक जाँच का रिकॉर्ड', in: RECORD },
  hashPhoto: { en: 'Picture, SHA-256', hi: 'तस्वीर, SHA-256', in: RECORD },
  hashDesign: { en: 'Drawing, SHA-256', hi: 'ड्रॉइंग, SHA-256', in: RECORD },
  /** The heading of the decision column of the findings table. */
  decidedHead: { en: 'A person decided', hi: 'इंसान का फ़ैसला', in: RECORD },
  /** The start of a confirmed cell: the word and a comma, then the time of day (`Confirmed, 14:05`). */
  confirmed: { en: 'Confirmed', hi: 'पुष्टि की', in: RECORD_WORDS },
  undecided: { en: 'Not decided', hi: 'फ़ैसला बाकी', in: RECORD_WORDS },
  /** The line under the count: how many were seen built (`restRepaired`, the sentence the screen's own heading no longer carries). */
  rest: { en: '{n} seen built. Position and size not checked.', hi: '{n} बने दिखे। जगह और साइज़ नहीं जाँचे गए।', in: 'shared/words.ts' },
  /** The label of the facts row that says how the outlines were placed, and the sentence of an uploaded photograph (`LIMITS.outline`). */
  placementHead: { en: 'Placement', hi: 'जगह का अनुमान', in: RECORD },
  placement: { en: 'Outlines within about {cm} cm at {m} m.', hi: '{m} m पर आउटलाइन लगभग {cm} cm के अंदर।', in: 'shared/words.ts' },
} as const satisfies Record<string, Pin>;

export const S = {
  /** The screen's own page, which the printer does not get (web/src/ui/result/CheckResult.tsx). */
  printScreen: '.pr-screen',
  /** The record of the check, as the printer gets it. */
  record: 'section.ck[data-sheet="record"]',
  heading: 'h1.ck-title',
  /** The facts under the title (term and value) and the count sentence and the line under it. */
  factTerms: 'dl.ck-facts dt',
  factValues: 'dl.ck-facts dd',
  count: 'p.ck-answer',
  rest: 'p.ck-rest',
  picture: '.pic',
  /** The stored photograph inside the picture's frame. */
  photo: '.pic img',
  /** The ring plates of the record's picture. The shared selectors of these skip the print copy, so the record has its own. */
  ringPlate: 'a.pu-plate[data-n]',
  /** A plate of the table: the number, solid red for "Not built", broken red edge for "Cannot judge". */
  plate: '.plate',
  plateNb: '.plate--nb',
  plateCj: '.plate--cj',
  /** The findings table and its parts. */
  table: 'table.ck-tbl',
  headCells: 'table.ck-tbl thead th',
  rows: 'table.ck-tbl tbody tr',
  /** The last cell of a row: what a person decided. */
  decidedCell: 'td:last-child',
  hashes: 'dl.ck-hash',
  hashTerms: 'dl.ck-hash dt',
  hashValues: 'dl.ck-hash dd',
  /** The QR sheets of the project as the printer gets them: those of the print box (`.pr-print`). The preview on the screen is a sheet too, inside `.pr-screen`, and is not counted. */
  sheets: '.pr-print section.a4[data-sheet]',
  /** The length lettered under the printed sheet's bar (`100 mm`). */
  sheetBarFigure: 'p.qs-barfig',
  /** The sheet when its motion may run (`go`), and the wait's string, which runs on real time and is left out of the proof's wait for motion to end. */
  go: '.page.go',
  lf: '.lf',
} as const;
