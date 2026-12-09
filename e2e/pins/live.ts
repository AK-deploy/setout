import type { Pin } from '../words';

/**
 * The words and selectors of the camera view (live.setup.ts, live.e2e.ts): the page before the camera, the live states, the scope
 * line and the check band. Read against `web/src/ui/Live.tsx`, `capture/LiveBand.tsx`, `capture/LiveStart.tsx`,
 * `capture/Scope.tsx` and `capture/words.ts`. Where the finished code differs from the task as first written, the code is followed:
 *  - there is no `data-state` on the screen's root; the state is `data-lock` on the state word (`search`, `locked`, `held`, `lost`),
 *    and the page before the camera is the one with `.cap-page` and no camera stage on show;
 *  - the sheet's place line is the header's (`P1 front, left corner`), made of the sheet id and the place pinned here.
 * The words of the wait, the virtual site and the no-model notice are in pins/flow.ts and words.ts; this file holds the rest.
 */

const CAP = 'web/src/ui/capture/words.ts';

export const W = {
  // the page before the camera
  startCamera: { en: 'Start camera', hi: 'कैमरा शुरू करें', in: CAP },
  photoInstead: { en: 'Check a photo instead', hi: 'इसकी जगह फ़ोटो जाँचें', in: CAP },
  stand: { en: 'Stand about 1 m from the sheet and point at its code.', hi: 'शीट से लगभग 1 m दूर खड़े हों और फ़ोन उसके कोड की ओर करें।', in: CAP },
  /** Where sheet P1 is fixed, as the data states it; the Hindi is the pair of FIXED. */
  fixedP1: { en: 'On a stand at the site gate, 1.3 m above the ground', hi: 'साइट गेट पर स्टैंड पर, ज़मीन से 1.3 m ऊपर', in: CAP },
  /** The place of sheet P1; the header says the sheet's id, a space, then this. */
  whereP1: { en: 'front, left corner', hi: 'सामने, बायाँ कोना', in: 'shared/words.ts' },

  // the camera on
  stop: { en: 'Stop camera', hi: 'कैमरा बंद करें', in: CAP },
  search: { en: 'Point at the sheet’s code', hi: 'फ़ोन शीट के कोड की ओर करें', in: CAP },
  locked: { en: 'Locked', hi: 'लॉक', in: CAP },
  held: { en: 'Held by sensors, {s} s', hi: 'सेंसर पर टिका है, {s} s', in: CAP },
  turn: { en: 'Turn, do not walk.', hi: 'घूमें, चलें नहीं।', in: CAP },
  lost: { en: 'Lost. Point back at the sheet’s code.', hi: 'कोड छूट गया। फ़ोन फिर शीट के कोड की ओर करें।', in: CAP },
  distance: { en: 'Code {m} m away.', hi: 'कोड {m} m दूर।', in: 'shared/words.ts' },
  wrongCode: { en: 'That code belongs to another sheet. This view is for {id}.', hi: 'वह कोड किसी और शीट का है। यह दृश्य {id} के लिए है।', in: CAP },
  lockFirst: { en: 'Lock first', hi: 'पहले लॉक करें', in: CAP },

  // the scope line and its choices; the line is the scope, a comma and the floors
  scopeAuto: { en: 'Everything in view', hi: 'जो दिख रहा है वह सब', in: CAP },
  allFloors: { en: 'all floors', hi: 'सभी मंज़िलें', in: CAP },
  change: { en: 'Change', hi: 'बदलें', in: CAP },
  done: { en: 'Done', hi: 'हो गया', in: CAP },
  whatToCheck: { en: 'What to check', hi: 'क्या जाँचना है', in: CAP },
  floor: { en: 'Floor', hi: 'मंज़िल', in: CAP },

  // saving the virtual site's view as the camera footage
  saveView: { en: 'Save this view as a photo', hi: 'इस दृश्य को फ़ोटो के रूप में सहेजें', in: CAP },
} as const satisfies Record<string, Pin>;

export const S = {
  /** The page before the camera, and the camera's stage (hidden until the camera is on). */
  startPage: '.cap-page',
  stage: '.cap-stage',
  /** The design drawn over the camera picture. */
  overlay: '.cap-stage canvas',
  /** The state word, with the state in `data-lock`. */
  word: 'h1.cap-word[data-lock]',
  locked: 'h1.cap-word[data-lock="locked"]',
  /** The one line under the state word. */
  sub: 'p.cap-sub',
  /** The scope line, with its Change control. */
  scope: 'p.cap-scope',
  /** The two choices behind Change. */
  pickers: '.cap-pickers',
} as const;
