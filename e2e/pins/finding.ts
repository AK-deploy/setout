/**
 * The words and selectors of one finding (`/checks/:id?n=<n>`, one sheet at every width) that the shared pins do not hold.
 * Written from the finished code (`web/src/ui/result/FindingSheet.tsx`, `PlateStrip.tsx`, `Severity.tsx`, `foot.ts`,
 * `sheet-words.ts`, `text.ts`, `web/src/ui/draw/EvidencePair.tsx`, `KeyPlanView.tsx`). Where the finished code differs from the
 * task as first written, the code is followed:
 *  - the first picture of the pair is tabbed "Site" on a check made from an uploaded photograph and "Virtual site" on a check
 *    made on the virtual site (`EvidencePair`: `run.source === 'virtual'`); the browser tests seed photographs, so `site` stays "Site";
 *  - the key plan is named by the element's name (`planName` of sheet-words.ts: "Key plan: Column B3"), and "seen from P1" follows when the
 *    check has a viewpoint, so a test matches the start of it;
 *  - the mark cell of the title block is the finding's number lettered, named "Finding 19" (`findingMark`), not a plate;
 *    the plates are the ones of the strip, and a Next key carries the next finding's plate;
 *  - the reason of a finding that cannot be judged is the first sentence of the rule table's line, and the reason of a finding
 *    that was not assessed is the table's whole line ("The model gave no answer for this element. Check it by eye."), so the
 *    test holds the first sentence inside it; a pass at low confidence has the hand-off reason, which is written in English on a Hindi page;
 *  - the strip is named by `findingsLabel` ("Findings" / "नतीजे"), and the plate of each link is its name: "19, Column B3, second floor, not built";
 *  - a decision is a stamp on the answer's line (`.f-stamp .stamp`, "Confirmed" or "False alarm"), the keys Undo and Next, and the row "Draft the issue".
 */
import type { Pin } from '../words';

export const W = {
  back: { en: 'Back', hi: 'पीछे', in: 'web/src/ui/kit/TitleBlock.tsx' },
  checkAgain: { en: 'Check again', hi: 'फिर से जाँचें', in: 'shared/words.ts' },
  stripAria: { en: 'Findings', hi: 'नतीजे', in: 'web/src/ui/result/sheet-words.ts' },
  /** What a screen reader hears for the plate of one finding in the strip ("19, Column B3, second floor, not built"). The status is lower case in English only. */
  plateName: { en: '{n}, {what}, {where}, {status}', hi: '{n}, {what}, {where}, {status}', in: 'web/src/ui/result/sheet-words.ts' },
  /** The name of the lettered number in the mark cell of the title block. */
  findingMark: { en: 'Finding {n}', hi: 'नतीजा {n}', in: 'web/src/ui/result/sheet-words.ts' },
  planAria: { en: 'Key plan: {what}', hi: 'की प्लान: {what}', in: 'web/src/ui/result/sheet-words.ts' },
  evGroup: { en: 'Evidence: the site and the drawing, side by side', hi: 'सबूत: साइट और ड्रॉइंग, साथ-साथ', in: 'shared/words.ts' },
  evAltSite: { en: 'The site around {what}, ringed where the drawing puts it.', hi: '{what} के आसपास की साइट, घेरा वहाँ जहाँ ड्रॉइंग इसे रखती है।', in: 'shared/words.ts' },
  evAltDrawing: { en: 'The drawing from the same spot, {what} ringed.', hi: 'उसी जगह से ड्रॉइंग, {what} पर घेरा।', in: 'shared/words.ts' },
  site: { en: 'Site', hi: 'साइट', in: 'shared/words.ts' },
  drawing: { en: 'Drawing', hi: 'ड्रॉइंग', in: 'shared/words.ts' },
  kindColumn: { en: 'Column', hi: 'कॉलम', in: 'shared/words.ts' },
  secondFloor: { en: 'second floor', hi: 'दूसरी मंज़िल', in: 'shared/words.ts' },

  // the reasons a finding is handed to a person (shared/findings.ts); no Hindi for them is approved, so both sides are English
  notSettled: {
    en: 'The two looks did not both see a deviation, so no flag is raised and no pass is given.',
    hi: 'The two looks did not both see a deviation, so no flag is raised and no pass is given.',
    in: 'shared/findings.ts',
  },
  reasonPassLow: { en: 'The check passed this element, but with low confidence.', hi: 'The check passed this element, but with low confidence.', in: 'shared/findings.ts' },
  reasonNotAssessed: { en: 'The model gave no answer for this element.', hi: 'The model gave no answer for this element.', in: 'shared/findings.ts' },

  // the rule table's reasons, in both languages (shared/severity.ts holds the English, web/src/ui/result/text.ts both)
  whyColumnMissing: {
    en: 'A column that is not there leaves the beams and slab above it without their support. Stop loading that bay until the structural engineer has seen it.',
    hi: 'जो कॉलम नहीं बना, उसके ऊपर के बीम और स्लैब बिना सहारे के रह जाते हैं। स्ट्रक्चरल इंजीनियर के देखने तक उस बे पर लोड न डालें।',
    in: 'web/src/ui/result/text.ts',
  },
  whyGuard: {
    en: 'Edge protection keeps people from falling off the working slab.',
    hi: 'किनारे की रेलिंग लोगों को काम वाली स्लैब से गिरने से बचाती है।',
    in: 'shared/severity.ts|web/src/ui/result/text.ts',
  },
  /** The one sentence a finding that cannot be judged shows for starter bars: the first sentence of the table's line. */
  whyStarter: {
    en: 'Starter bars are the connection to the next lift of the column.',
    hi: 'स्टार्टर बार कॉलम की अगली लिफ़्ट से जोड़ हैं।',
    in: 'web/src/ui/result/text.ts',
  },
  confirmOnSite: { en: 'Confirm on site', hi: 'साइट पर पुष्टि करें', in: 'web/src/ui/result/text.ts' },

  // deciding: the stamp, the key that leads on, the row that drafts the issue (web/src/ui/result/sheet-words.ts, text.ts)
  confirmed: { en: 'Confirmed', hi: 'पुष्टि हुई', in: 'web/src/ui/result/sheet-words.ts' },
  falseAlarmStamp: { en: 'False alarm', hi: 'ग़लत चेतावनी', in: 'shared/words.ts' },
  next: { en: 'Next', hi: 'अगला', in: 'web/src/ui/result/sheet-words.ts' },
  draftIssue: { en: 'Draft the issue', hi: 'इश्यू ड्राफ़्ट करें', in: 'web/src/ui/result/text.ts' },
  notSaved: { en: 'The decision could not be saved.', hi: 'निर्णय सहेजा नहीं जा सका।', in: 'web/src/ui/result/text.ts' },
} as const satisfies Record<string, Pin>;

export const S = {
  // A pin that is only used under a scope names what is inside the scope and never the scope itself: in a chained locator
  // (`strip.locator(S.x)`) Playwright does not let the scope element match a part of the selector.

  /** The answer: the outcome word, a heading of its own. */
  answer: 'h1.t-answer',
  /** The answer's line: the answer and, once decided, the stamp beside it. */
  answerLine: '.f-hd',
  /** The stamp of a decision, and the frame that takes focus when one appears. */
  stampOnAnswer: '.f-stamp .stamp',
  decided: '.f-stamp[data-decided]',
  /** The severity mark: a cloud round the word, a double underline, a single underline. */
  sevHigh: 'p.sev.sev--high',
  sevMed: 'p.sev.sev--med',
  sevLow: 'p.sev.sev--low',
  /** The confidence string (a mark of the old finding, which this sheet no longer draws). */
  conf: 'svg.conf',

  /** The pair of pictures: the photograph, a ring on each, and nothing under them. */
  evImage: '.evs .ev img',
  evRing: '.evs g.ring',
  evRingBroken: '.evs g.ring.cj',
  caption: 'figcaption',

  /** The standards, in the lettering face, under the reason. */
  standards: 'p.ref.fig',
  /** The row that opens the issue, under "Details". */
  draftRow: 'a.recrow[href*="issue=1"]',
  /** On the result page, the row of a finding that has a decision, and the tick a confirmed row wears. */
  rowDecided: '.frow[data-decided]',
  rowTick: '.fdec',
  /** The bracket that ends the strip when it scrolls. */
  brk: 'svg.brk',
} as const;
