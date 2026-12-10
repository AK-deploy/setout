import type { Pin } from '../words';

/**
 * The words and selectors of the camera pages (live.setup.ts, live.e2e.ts): the sheet's page before the camera and the camera view
 * with its marks and its one key. Read against `web/src/ui/Live.tsx`, `capture/SheetStart.tsx`, `capture/CamView.tsx`,
 * `capture/CodeTicks.tsx`, `capture/Scope.tsx`, `capture/words.ts`, `draw/CameraMarks.tsx`, `draw/StationPlan.tsx` and `draw/StationSketch.tsx`.
 * Where the finished code differs from the task as first written, the code is followed:
 *  - the view writes no word on the sheet; the sentence of each state is for a screen reader (`CAM_SAID`, in a `role="status"` that is
 *    clipped), and it is written with a straight apostrophe ("sheet's");
 *  - the page before the camera says no sentence of where the sheet is fixed or where to stand: its head is the sheet's mark at poster
 *    size and the place's name, its drawing is the plan of where to stand (a sheet on a stand, as P1 is) and its keys are in the title
 *    block. The setting-out sketch (`StationSketch`) is the drawing of a floor sheet, and a floor sheet never reaches this page (its
 *    code opens the unit view), so its name is not pinned here. "Stop camera" and "Lock first" are gone: the way back is `W.back` of
 *    words.ts, and the wait's key is `W.stop` of words.ts;
 *  - the held and the lost states are the classes `cam--held` and `cam--lost`, which the source builds in a template literal
 *    (`cam--${lock}`), so they are pinned by the attribute form, which the static check can follow;
 *  - the open station is Station 1 or Station 2 by the side the footage stands on, so both buttons are pinned.
 * The words of the wait, the virtual site and the no-model notice are in pins/flow.ts and words.ts; this file holds the rest.
 */

const CAP = 'web/src/ui/capture/words.ts';
const CAM = 'web/src/ui/capture/CamView.tsx';

export const W = {
  // the page before the camera
  startCamera: { en: 'Start camera', hi: 'कैमरा शुरू करें', in: CAP },
  /** The place of sheet P1; the page's heading says it, and the camera view's title block says the sheet's id, a space, then this. */
  whereP1: { en: 'front, left corner', hi: 'सामने, बायाँ कोना', in: 'shared/words.ts' },
  /** The name of the sheet's mark at poster size. */
  sheetName: { en: 'Sheet {id}', hi: 'शीट {id}', in: 'web/src/ui/draw/StationSketch.tsx' },

  // the camera view: its one key, and the sentence of each state for a screen reader
  check: { en: 'Check', hi: 'जाँचें', in: CAM },
  camSearching: { en: "Camera view. Looking for the sheet's code.", hi: 'कैमरा व्यू। शीट का कोड ढूँढ़ा जा रहा है।', in: CAM },
  camFound: { en: 'Camera view. The code is found and the drawing is laid over the view.', hi: 'कैमरा व्यू। कोड मिल गया, ड्रॉइंग व्यू पर रखी है।', in: CAM },
  camHeld: {
    en: 'Camera view. The code is out of view; its place is held for a short while. Turn, do not walk.',
    hi: 'कैमरा व्यू। कोड व्यू से बाहर है; उसकी जगह कुछ देर तक याद है। घूमें, चलें नहीं।',
    in: CAM,
  },
  camLost: { en: "Camera view. The code is lost. Point back at the sheet's code.", hi: 'कैमरा व्यू। कोड छूट गया। फिर से शीट के कोड की ओर करें।', in: CAM },
  /** A phone that was never measured: the steps of the two stations. */
  camFirst0: {
    en: 'Camera view. The code is found. Look at it from station 1 on the left, then from station 2 on the right.',
    hi: 'कैमरा व्यू। कोड मिल गया। इसे पहले बाईं ओर के स्टेशन 1 से, फिर दाईं ओर के स्टेशन 2 से देखें।',
    in: CAM,
  },
  camFirst1: {
    en: 'Camera view. The code is found. Station 1 is done; move right to station 2.',
    hi: 'कैमरा व्यू। कोड मिल गया। स्टेशन 1 हो गया; दाईं ओर स्टेशन 2 पर जाएँ।',
    in: CAM,
  },
  camFirst1r: {
    en: 'Camera view. The code is found. Station 2 is done; move left to station 1.',
    hi: 'कैमरा व्यू। कोड मिल गया। स्टेशन 2 हो गया; बाईं ओर स्टेशन 1 पर जाएँ।',
    in: CAM,
  },
  /** The open station's button: its name is what a screen reader hears; the picture has no word. */
  stationMove: { en: 'Station 2: move right', hi: 'स्टेशन 2: दाईं ओर जाएँ', in: 'web/src/ui/draw/CameraMarks.tsx' },
  stationMoveLeft: { en: 'Station 1: move left', hi: 'स्टेशन 1: बाईं ओर जाएँ', in: 'web/src/ui/draw/CameraMarks.tsx' },

  // a code of another sheet
  wrongCode: { en: 'That code belongs to another sheet. This view is for {id}.', hi: 'वह कोड किसी और शीट का है। यह दृश्य {id} के लिए है।', in: CAP },

  // the two fields of the scope, over the picture
  whatToCheck: { en: 'What to check', hi: 'क्या जाँचना है', in: CAP },
  floor: { en: 'Floor', hi: 'मंज़िल', in: CAP },
} as const satisfies Record<string, Pin>;

export const S = {
  /** The page before the camera, and the page of the camera view (the sheet's own class). */
  startPage: '.page.s6',
  camPage: '.page.s6c',
  /** The sheet's mark at poster size, in the head of the page before the camera. */
  sheetMark: '.t-mark',
  /** The setting-out sketch of a floor sheet (a floor sheet opens the unit view, so no test of this page reaches it). */
  sketch: 'svg.sk',

  /** The view; its class is its state. */
  cam: '.cam',
  camSearching: '.cam.cam--searching',
  camLocked: '.cam.cam--locked',
  /** The source builds these two names in a template literal, so they are pinned by the attribute form. */
  camHeld: '.cam[class~="cam--held"]',
  camLost: '.cam[class~="cam--lost"]',
  /** The view of a phone not yet measured: the two stations stand over the picture. */
  first: '.cam.is-first',
  /** The design drawn over the picture, and the marks of the code over it (four ticks and a dot). */
  overlay: '.cam canvas',
  ticks: 'svg.cam-over',
  /** The sentence of the state, for a screen reader. */
  status: '.cam [role="status"]',
  /** Everything of the view that is not the sentence for a screen reader and not the scope fields: the marks, which hold no word. */
  marks: '.cam > :not(.cam-scope):not(.sr)',
  scopeFields: '.scope-fields',

  /** The two stations of the first time, one path each; a station that the code was seen from is `is-done`. */
  stations: '.cam-st',
  station: '.cam-st .c-st',
  stationDone: '.cam-st .c-st.is-done',
  /** The open station's button. */
  stationGo: '.cam-st button.cam-go',
} as const;
