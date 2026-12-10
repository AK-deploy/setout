/**
 * The words and selectors of the result of a check (`/checks/:id`, one sheet at every width; the phone is 360 x 800) that the shared
 * pins do not hold. Where the finished code differs from the task as first written, the code is followed:
 *  - the heading is the count: a numeral at 112 px, "of {total}" and "need a person" beside it, and the whole sentence as the
 *    heading's name (`Count` of web/src/ui/result/ResultParts.tsx, `needParts` of sheet-words.ts); its singular is "needs a person";
 *  - "{n} not assessed" is a row of its own (`NotAssessedRow`): the number and the words are the shared pin `W.notAssessed`, the
 *    sentence "The model did not answer {f} of {c} calls." and the provider's own messages stay on the row (`p.why`), and so does the
 *    way to check again; the names of the elements are links behind its plus. The two-sentence pins of the old list are gone;
 *  - the switch under the picture names the site "Site" on a photograph that was uploaded and "Virtual site" on the virtual site
 *    (`ResultSheet.tsx`), so the cell of an uploaded photograph is pinned here as `uploadSite`;
 *  - the sheet's place is the project's place (title block, line 2); the camera position is the title block's mark, named "View P1".
 */
import type { Pin } from '../words';

const SHEET_WORDS = 'web/src/ui/result/sheet-words.ts';
const OUTCOME_IN = 'shared/findings.ts|web/src/ui/status-words.ts';

export const W = {
  /** The count's name when exactly one needs a person (the plural, `W.need` of the shared pins, is everything else, 0 included). */
  needOne: { en: '1 of {total} needs a person', hi: '{total} में से 1 ख़ुद देखें', in: SHEET_WORDS },
  /** The two lines beside the numeral. */
  of: { en: 'of {total}', hi: '{total} में से', in: SHEET_WORDS },
  needTail: { en: 'need a person', hi: 'ख़ुद देखें', in: SHEET_WORDS },
  needsTail: { en: 'needs a person', hi: 'ख़ुद देखें', in: SHEET_WORDS },
  /** The words after the number of passes, in the row that holds the eye. */
  seenBuilt: { en: 'seen built', hi: 'बने दिखे', in: SHEET_WORDS },
  /** The one inked key of the title block, then the worst one's plate. */
  startWith: { en: 'Start with', hi: 'शुरू करें', in: SHEET_WORDS },
  /** The heads of the two groups of the list: the outcome words. */
  notBuilt: { en: 'Not built', hi: 'नहीं बना', in: OUTCOME_IN },
  cannotJudge: { en: 'Cannot judge', hi: 'तय नहीं हो सका', in: OUTCOME_IN },
  /** The name of the switch under the picture. */
  pictureGroup: { en: 'Picture', hi: 'तस्वीर', in: SHEET_WORDS },
  /** The first cell of that switch on a photograph that was uploaded (the other cell is `W.drawing` of the shared pins). */
  uploadSite: { en: 'Site', hi: 'साइट', in: 'shared/words.ts' },
  /** The title block's mark cell, named for a screen reader. */
  viewMark: { en: 'View {id}', hi: 'व्यू {id}', in: SHEET_WORDS },
  /** The demo project's place, line 2 of the title block. */
  jobPlace: { en: 'Baner, Pune', hi: 'Baner, Pune', in: 'shared/demo.ts' },
  /** A limit line of the old face; the Details sheet holds it, the result does not. */
  limitOutline: { en: 'Outlines within about {cm} cm at {m} m.', hi: '{m} m पर आउटलाइन लगभग {cm} cm के अंदर।', in: 'shared/words.ts' },
  /** The note on the not-assessed row when some calls got no answer. */
  notAssessedCalls: { en: 'The model did not answer {f} of {c} calls.', hi: 'मॉडल ने {c} में से {f} बार जवाब नहीं दिया।', in: 'shared/words.ts' },
  checkAgain: { en: 'Check again', hi: 'फिर से जाँचें', in: 'shared/words.ts' },
  whereP1: { en: 'front, left corner', hi: 'सामने, बायाँ कोना', in: 'shared/words.ts' },
  checkAnother: { en: 'Check another view', hi: 'दूसरा दृश्य जाँचें', in: 'web/src/ui/result/text.ts' },
} as const satisfies Record<string, Pin>;

export const S = {
  /** The page of a result where nothing needs a person. */
  none: '.page.s3.s3--none',
  /** The count: the numeral, and the two lines beside it. */
  countNumber: '.count .t-mark',
  countWord: '.count .cw .t-title',
  /** The row of what was seen built: its head (a button, with the plus), the eye, the number, and what it opens to. */
  seenOpen: '.seenfold:not(.na) > .seenrow',
  seenEye: '.seenfold:not(.na) .seenrow .seen',
  seenNumber: '.seenfold:not(.na) .seenrow .fig',
  seenBody: '.seenfold:not(.na) .seen-body',
  /** The row of what was not assessed: its head, its number, the notes of why, the way to check again, and the names behind the plus. */
  naFold: '.seenfold.na',
  naRow: '.seenfold.na > .seenrow',
  naNumber: '.seenfold.na > .seenrow .fig',
  naWhy: '.seenfold.na p.why',
  naLink: '.seenfold.na .elinks a',
  /** The heading of a group of the list, and its count. */
  groupCount: '.gh .fig',
  /** What a row of the list holds: the plate, the name, the place and a decorative key plan. */
  rowPlate: '.frow .plate',
  rowName: '.frow .t-title',
  rowPlace: '.frow .t-min',
  rowPlan: '.frow .keyplan',
  /** The switch under the picture. */
  pictureSwitch: '.cut.sd',
  /** The photograph the Drawing view prints in grey. */
  greyPicture: 'img.is-grey',
  /** A broken plate on the picture: the finding cannot be judged. */
  ringCannot: 'a.pu-plate .pp.cj:not(.pr-print *)',
} as const;
