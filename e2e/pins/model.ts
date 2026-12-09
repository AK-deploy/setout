import type { Pin } from '../words';

/**
 * The words and selectors of the model viewer (`/model/:project`, model.e2e.ts), read from the finished `web/src/ui/Viewer.tsx`,
 * `setup/FloorControl.tsx` and `setup/element.ts`. Where the task as first written differed, the code is followed: a fresh
 * browser is told "No check has been run on this model from this browser." (the sentence "Not in the last check." is for a check
 * that holds no answer about the element), and the sample building has three floors, so the floor control reads All, G, 1, 2.
 */

export const W = {
  caption: { en: 'Design model, not a photo. Not to scale.', hi: 'डिज़ाइन मॉडल, फ़ोटो नहीं। स्केल पर नहीं।', in: 'web/src/ui/Viewer.tsx' },
  modelLabel: {
    en: '3D design model. Drag to turn, scroll to zoom, tap an element.',
    hi: '3D डिज़ाइन मॉडल। घुमाने के लिए खींचें, ज़ूम के लिए स्क्रॉल करें, किसी हिस्से पर टैप करें।',
    in: 'web/src/ui/Viewer.tsx',
  },
  tapHint: { en: 'Tap an element on the model to see its schedule data.', hi: 'किसी हिस्से का शेड्यूल देखने के लिए मॉडल पर उस पर टैप करें।', in: 'web/src/ui/Viewer.tsx' },
  floor: { en: 'Floor', hi: 'मंज़िल', in: 'web/src/ui/setup/FloorControl.tsx' },
  all: { en: 'All', hi: 'सभी', in: 'web/src/ui/setup/FloorControl.tsx' },
  moreData: { en: 'More schedule data', hi: 'शेड्यूल का बाक़ी डेटा', in: 'web/src/ui/Viewer.tsx' },
  lastCheck: { en: 'Last check', hi: 'पिछली जाँच', in: 'web/src/ui/Viewer.tsx' },
  openCheck: { en: 'Open the check', hi: 'जाँच खोलें', in: 'web/src/ui/Viewer.tsx' },
  askField: { en: 'Ask about this element', hi: 'इस एलिमेंट के बारे में पूछें', in: 'web/src/ui/Viewer.tsx' },
  ask: { en: 'Ask', hi: 'पूछें', in: 'web/src/ui/Viewer.tsx' },

  /** The three sentences under "Last check" that say no answer was read for the element. */
  noCheck: { en: 'No check has been run on this model from this browser.', hi: 'इस ब्राउज़र से इस मॉडल की कोई जाँच नहीं हुई है।', in: 'web/src/ui/setup/element.ts' },
  notIn: { en: 'Not in the last check.', hi: 'पिछली जाँच में नहीं था।', in: 'web/src/ui/setup/element.ts' },
  noModelLast: { en: 'No AI model is connected. Nothing looked at this picture.', hi: 'कोई AI मॉडल नहीं जुड़ा है। इस तस्वीर को किसी ने नहीं देखा।', in: 'web/src/ui/setup/element.ts' },
  /** The pass sentence and the second-look word of a deviation; the outcome word comes from `OUTCOME`. */
  passSeen: { en: 'Seen built. Position and size not checked from this photo.', hi: 'बना हुआ दिखा। इस फ़ोटो से जगह और साइज़ नहीं जाँचे गए।', in: 'shared/words.ts' },
  twoLooksAgree: { en: 'Two looks agree', hi: 'दोनों जाँच सहमत', in: 'web/src/ui/status-words.ts' },

  /** The name and the place of an element: the kind word, and the two floors the test opens. */
  kindColumn: { en: 'Column', hi: 'कॉलम', in: 'shared/words.ts' },
  groundFloor: { en: 'ground floor', hi: 'भूतल', in: 'shared/words.ts' },
  secondFloor: { en: 'second floor', hi: 'दूसरी मंज़िल', in: 'shared/words.ts' },

  /** The labels of the schedule keys of a column (`PROP_WORDS`): the four shown first, then the four behind the details line. */
  propSize: { en: 'Size', hi: 'साइज़', in: 'web/src/ui/setup/element.ts' },
  propMainBars: { en: 'Main bars', hi: 'मेन बार', in: 'web/src/ui/setup/element.ts' },
  propConcrete: { en: 'Concrete', hi: 'कंक्रीट', in: 'web/src/ui/setup/element.ts' },
  propSteel: { en: 'Steel', hi: 'स्टील', in: 'web/src/ui/setup/element.ts' },
  propTies: { en: 'Ties', hi: 'टाई', in: 'web/src/ui/setup/element.ts' },
  propClearCover: { en: 'Clear cover', hi: 'क्लियर कवर', in: 'web/src/ui/setup/element.ts' },
  propTopLevel: { en: 'Top level', hi: 'टॉप लेवल', in: 'web/src/ui/setup/element.ts' },
  propGrid: { en: 'Grid', hi: 'ग्रिड', in: 'web/src/ui/setup/element.ts' },
} as const satisfies Record<string, Pin>;

export const S = {
  /** The one WebGL canvas the model is drawn on, and the box that holds it. */
  canvas: '.mv-view canvas',
  canvasBox: '.sh-canvas',
  figure: 'figure.sh-fig',
  /** The notice above the model that says the last check had no model. */
  noModelBanner: 'p.notice.sh-nomodel',
  /** The panel of the picked element: its name, its floor, its schedule values, and the sentence under "Last check". */
  panel: '.sh-panel',
  elName: '.sh-el-head h1.name',
  elWhere: '.sh-el-head p.q',
  term: '.sh-dl dt',
  value: '.sh-dl dd',
  last: '.sh-last',
  /** The rows behind "More schedule data". */
  moreTerm: 'details.more dt',
  moreValue: 'details.more dd',
} as const;
