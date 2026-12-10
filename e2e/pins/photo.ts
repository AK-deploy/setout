import type { Pin } from '../words';

/**
 * The words and selectors of the photograph check (photo.e2e.ts): the upload screen at `/a/:project/:anchor?photo=1`, what it says
 * when the server refuses a picture, and the line that names a stored check as an uploaded photograph. Read against
 * `web/src/ui/capture/PhotoCheck.tsx`, `capture/photo.css`, `capture/ProblemBody.tsx`, `capture/WaitBand.tsx`, `capture/words.ts`,
 * `check/problem.ts`, `result/ResultSheet.tsx` and `setup/CheckRecord.tsx`. Where the finished code differs from the task as first
 * written, the code is followed:
 *  - the page is a sheet; its title block holds the keys. Before anything is chosen the one key is the inked "Choose a photo" (a
 *    camera pictogram); "Check this photo" is not on the page until a file is chosen, and then it is the inked key beside the paper
 *    "Choose a photo". There is no hatched "Check this photo";
 *  - the four sample views sit under the heading "Virtual site" (the words of the virtual site's sheet); each is a button named by
 *    its sheet ("P1", then where it is), and the two sentences of the old page ("The photo must show...", "Or use a sample view")
 *    and the line that the views are simulated are gone;
 *  - the notice of a server with no model says "No AI model is connected." and nothing more;
 *  - the wait is the title block with the timing string and one key, "Stop" (`W.stop` of words.ts);
 *  - the refusal is a state (`section.state`, an alert) with the keys in the title block: "See an example" (paper) then "Take
 *    another" (inked, last);
 *  - the result of an uploaded photograph carries no limit sentence; the printed record of the check says how it was made.
 */

const CAP = 'web/src/ui/capture/words.ts';

export const W = {
  uploadHead: { en: 'Check a photo', hi: 'फ़ोटो जाँचें', in: CAP },
  choose: { en: 'Choose a photo', hi: 'फ़ोटो चुनें', in: CAP },
  checkThis: { en: 'Check this photo', hi: 'यह फ़ोटो जाँचें', in: CAP },

  refusedHead: { en: 'No QR sheet was found in this photo.', hi: 'इस फ़ोटो में कोई QR शीट नहीं मिली।', in: CAP },
  refusedDo: { en: 'Take it again with the sheet fully in view, in focus.', hi: 'शीट को पूरा और फ़ोकस में रखकर फ़ोटो दोबारा लें।', in: CAP },
  takeAnother: { en: 'Take another', hi: 'दूसरी फ़ोटो लें', in: CAP },
  seeExample: { en: 'See an example', hi: 'उदाहरण देखें', in: CAP },

  /** The two other headlines a failed photo check could show instead; a refusal is neither. */
  offline: { en: 'No connection.', hi: 'कनेक्शन नहीं है।', in: 'shared/words.ts' },
  failed: { en: 'The check failed.', hi: 'जाँच विफल रही।', in: CAP },

  /** The headline of the result when one model's count is exactly one (the count's name, `needParts` of the result sheet). */
  needOne: { en: '1 of {total} needs a person', hi: '{total} में से 1 ख़ुद देखें', in: 'web/src/ui/result/sheet-words.ts' },
  /** The key of the no-model result: it saves the picture. */
  savePicture: { en: 'Save picture', hi: 'तस्वीर सेव करें', in: 'web/src/ui/result/text.ts' },
  /** The sentence of the old caption band that no result of an uploaded photograph says any more. */
  limitOutline: { en: 'Outlines within about {cm} cm at {m} m.', hi: '{m} m पर आउटलाइन लगभग {cm} cm के अंदर।', in: 'shared/words.ts' },

  /** How a stored check made from a photograph is named in the printed record of the check ("Made"). */
  sourceUpload: { en: 'Uploaded photo', hi: 'अपलोड की गई फ़ोटो', in: 'web/src/ui/setup/record.ts' },
} as const satisfies Record<string, Pin>;

export const S = {
  /** The one file input of the screen; it is hidden from sight and takes the file by `setInputFiles`. */
  fileInput: 'input[type="file"]',
  /** The heading over the sample views (it takes focus after "See an example"). */
  listHead: '.ph-sub',
  /** The list of sample views, and the sheet each one is named after. */
  views: 'ul.ph-views',
  viewName: '.ph-views .t-title',
  /** The picture of the file that was chosen. */
  chosen: '.ph-chosen',
  /** The title block of the wait: the timing string, then one key. */
  waitBlock: 'footer.wait-tb',
  waitString: '.wait-rule',
  /** What to do, the line under the headline of a state (the refusal, and the no-model result). */
  todo: 'section.state p',
  /** The result of a check made with no model. */
  noModelPage: '.s3--no-model',
  /** The record of the check as the printer gets it; it holds how the check was made. */
  recordFacts: '.pr-print .ck-facts',
} as const;
