import type { Pin } from '../words';

/**
 * The words and selectors of the photograph check (photo.e2e.ts): the upload screen at `/a/:project/:anchor?photo=1`, what it says
 * when the server refuses a picture, and the line that names a stored check as an uploaded photograph. Read against
 * `web/src/ui/capture/PhotoCheck.tsx`, `capture/ProblemBody.tsx`, `capture/words.ts`, `check/problem.ts` and `result/text.ts`.
 * Where the finished code differs from the task as first written, the code is followed:
 *  - the sample views are named by their sheet ("P1" to "P4") and sit under "Or use a sample view" and the line that they are
 *    simulated; a file chosen shows its picture and offers "Check this photo" (main) beside "Choose a photo" (outlined);
 *  - "Choose a photo" is a `<label>` for the hidden file input, so it is neither a link nor a button; the file is given to the input;
 *  - the refusal of a picture with no sheet is a page of its own with the two buttons stacked (main on top), not the side-by-side
 *    pair of `.foot-two`, so `expectFootOrder` does not apply to it;
 *  - the refusal says "No QR sheet was found in this photo." in both languages (the server's own sentence is English and says
 *    "in the photo"; the screen's pair is the one the person reads);
 *  - the no-model result of an uploaded photograph does not say "Uploaded photo" on a phone or on a laptop; the list of checks on a
 *    laptop does, in its Source column.
 */

const CAP = 'web/src/ui/capture/words.ts';

export const W = {
  uploadHead: { en: 'Check a photo', hi: 'फ़ोटो जाँचें', in: CAP },
  uploadMust: { en: 'The photo must show one of this project’s sheets.', hi: 'फ़ोटो में इस प्रोजेक्ट की कोई एक शीट दिखनी चाहिए।', in: CAP },
  choose: { en: 'Choose a photo', hi: 'फ़ोटो चुनें', in: CAP },
  samples: { en: 'Or use a sample view', hi: 'या कोई सैंपल व्यू लें', in: CAP },
  checkThis: { en: 'Check this photo', hi: 'यह फ़ोटो जाँचें', in: CAP },

  refusedHead: { en: 'No QR sheet was found in this photo.', hi: 'इस फ़ोटो में कोई QR शीट नहीं मिली।', in: CAP },
  refusedDo: { en: 'Take it again with the sheet fully in view, in focus.', hi: 'शीट को पूरा और फ़ोकस में रखकर फ़ोटो दोबारा लें।', in: CAP },
  takeAnother: { en: 'Take another', hi: 'दूसरी फ़ोटो लें', in: CAP },
  seeExample: { en: 'See an example', hi: 'उदाहरण देखें', in: CAP },

  /** The two other headlines a failed photo check could show instead; a refusal is neither. */
  offline: { en: 'No connection.', hi: 'कनेक्शन नहीं है।', in: 'shared/words.ts' },
  failed: { en: 'The check failed.', hi: 'जाँच विफल रही।', in: CAP },

  /** How a stored check made from a photograph is named in the list of checks on a laptop. */
  sourceUpload: { en: 'Uploaded photo', hi: 'अपलोड की गई फ़ोटो', in: 'web/src/ui/result/text.ts' },
} as const satisfies Record<string, Pin>;

export const S = {
  /** The one file input of the screen; it is hidden from sight and takes the file by `setInputFiles`. */
  fileInput: 'input[type="file"]',
  /** The sentence over the sample views. */
  listHead: 'p.cap-list-head',
  /** The list of sample views, and the sheet each one is named after. */
  views: 'ul.cap-views',
  viewName: '.cap-views .name',
  /** The picture of the file that was chosen. */
  chosen: 'img.cap-chosen',
  /** The page that says why a photo was not used: a region announced as an alert. */
  problem: '.cap-page[role="alert"]',
  /** What to do, the line under the headline. */
  todo: 'p.run',
} as const;
