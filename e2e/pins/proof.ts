import type { Pin } from '../words';

/**
 * The words and selectors of the printed record of one check (`CheckRecord`, mounted for print on `/checks/:id`) that
 * `proof.e2e.ts` asserts before it writes the second PDF. Written against the finished code: where it differs from the task as first
 * written, the code is followed:
 *  - the closing sentence ends "not an approval." (the reference page says "not a sign-off");
 *  - the shortened hashes are `hashMid` of `web/src/ui/setup/record.ts` (the first twelve and the last twelve characters with an
 *    ellipsis between), not the whole hash of the reference page;
 *  - the fifth column is headed "A person decided" and each cell is `decisionWords` ("Confirmed, 14:05" or "Not decided");
 *  - the name "Setout" is printed as the page title (the browser's print header), which the kit's `usePageTitle` ends with the name.
 */

const RECORD = 'web/src/ui/setup/CheckRecord.tsx';
const RECORD_WORDS = 'web/src/ui/setup/record.ts';

export const W = {
  recordTitle: { en: 'Record of one check', hi: 'एक जाँच का रिकॉर्ड', in: RECORD },
  closing: {
    en: 'A person confirms each finding on site. This is a record of a check, not an approval.',
    hi: 'हर नतीजे की पुष्टि इंसान साइट पर करता है। यह एक जाँच का रिकॉर्ड है, मंज़ूरी नहीं।',
    in: RECORD,
  },
  hashPhoto: { en: 'Picture, SHA-256', hi: 'तस्वीर, SHA-256', in: RECORD },
  hashDesign: { en: 'Drawing, SHA-256', hi: 'ड्रॉइंग, SHA-256', in: RECORD },
  /** The heading of the decision column of the findings table. */
  decidedHead: { en: 'A person decided', hi: 'इंसान का फ़ैसला', in: RECORD },
  /** The start of a confirmed cell: the word and a comma, then the time of day (`Confirmed, 14:05`). */
  confirmed: { en: 'Confirmed', hi: 'पुष्टि की', in: RECORD_WORDS },
  undecided: { en: 'Not decided', hi: 'फ़ैसला बाकी', in: RECORD_WORDS },
  /** The line the repair adds under the picture: what the structure check looks at. */
  limitRepaired: { en: 'Checks whether each element is there, not where or how big.', hi: 'हर एलिमेंट है या नहीं, यह जाँचता है; कहाँ या कितना बड़ा, यह नहीं।', in: 'shared/words.ts' },
} as const satisfies Record<string, Pin>;

export const S = {
  /** The screen's own page, which the printer does not get (web/src/ui/result/CheckResult.tsx). */
  printScreen: '.pr-screen',
  /** The record of the check, as the printer gets it. */
  record: 'section.ck[data-sheet="record"]',
  heading: 'h1.ck-title',
  /** The count sentence and the rest line of the record are paragraphs, not the screen's `h1.answer`. */
  count: 'p.answer',
  rest: 'p.rest',
  picture: '.pic',
  /** The ring plates of the record's picture, the limit lines under it and a plate of its table. The shared selectors of these skip the print copy, so the record has its own. */
  ringPlate: 'a.pu-plate[data-n]',
  limits: 'ul.capband > li',
  plate: '.plate',
  /** The findings table and its parts. */
  table: 'table.ck-tbl',
  headCells: 'table.ck-tbl thead th',
  rows: 'table.ck-tbl tbody tr',
  /** The last cell of a row: what a person decided. */
  decidedCell: 'td:last-child',
  hashes: 'dl.ck-hash',
  hashTerms: 'dl.ck-hash dt',
  hashValues: 'dl.ck-hash dd',
  closing: 'p.ck-person',
  /** The QR sheets of the project as the printer gets them: those of the print box (`.pr-print`). The preview on the screen is a sheet too, inside `.pr-screen`, and is not counted. */
  sheets: '.pr-print section.a4[data-sheet]',
} as const;
