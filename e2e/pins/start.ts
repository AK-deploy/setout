import type { Pin } from '../words';

/**
 * The words and selectors of the start page, the settings screen and the kit's states (start.e2e.ts). They sit here so that the
 * shared files stay as BT-04 left them. Where the finished code differs from the task as first written, the code is followed:
 *  - the first "is" line reads "Visual check, not a survey." (shared `limitVisual`), not "A visual check, not a survey.";
 *  - the ask sentence of the settings screen is "Erase {c} and {i} now. ..." with each count said as "1 check" or "3 checks"
 *    (`countPhrase` in web/src/ui/setup/privacy.ts), not "Erase {c} checks and {i} issue from this phone now. ...";
 *  - erasing ends on the notice "Erased {c} and {i}.";
 *  - a check this browser does not own, an unknown model page and an unknown sheets page end on the kit's own "Page not found"
 *    (the screens turn a 404 into it); the server's sentence is shown in an `h2` marked `lang="en"` where the finished page shows
 *    the message (an unknown project on the camera page and on the planned-units page), and a sheet that is not in the project
 *    says so in the page's language.
 */

const HOME = 'web/src/ui/Home.tsx';
const PRIVACY = 'web/src/ui/Privacy.tsx';
const PRIVACY_WORDS = 'web/src/ui/setup/privacy.ts';
const SERVER = 'server/app.ts';
const SHARED = 'shared/words.ts';

export const W = {
  // the start page (web/src/ui/Home.tsx)
  job: { en: 'Check what is built against the drawing, on site.', hi: 'जो बना है उसे ड्रॉइंग से मिलाएँ, साइट पर ही।', in: HOME },
  how: { en: 'Scan the QR sheet on a column. The drawing appears over the building.', hi: 'कॉलम पर लगी QR शीट स्कैन करें। ड्रॉइंग बिल्डिंग के ऊपर दिखती है।', in: HOME },
  measured: {
    en: 'Measured so far only on pictures drawn by code. Not yet measured on a real site.',
    hi: 'अब तक सिर्फ़ कोड से बनी तस्वीरों पर नापा गया है। असली साइट पर अभी नहीं नापा गया।',
    in: HOME,
  },
  isJudge: { en: 'It says when it cannot judge.', hi: 'जब तय नहीं हो पाता, तो बताता है।', in: HOME },
  isSeverity: { en: 'Severity comes from a table in code, not the model.', hi: 'गंभीरता कोड की तालिका से आती है, मॉडल से नहीं।', in: HOME },
  isPerson: { en: 'A person decides.', hi: 'फ़ैसला इंसान करता है।', in: HOME },
  /** The first sentence of the body that opens under "Visual check, not a survey.". */
  isVisualBody: {
    en: 'In one measured run it found the five elements that were not built.',
    hi: 'एक नापी गई जाँच में इसने वे पाँच हिस्से पकड़े जो बने ही नहीं थे।',
    in: HOME,
  },
  tryVirtualSite: { en: 'Try the virtual site', hi: 'वर्चुअल साइट आज़माएँ', in: SHARED },
  drawing: { en: 'Start from a drawing', hi: 'ड्रॉइंग से शुरू करें', in: HOME },
  continue: { en: 'Continue: {name}', hi: 'जारी रखें: {name}', in: HOME },
  checks: { en: 'Checks', hi: 'जाँचें', in: HOME },
  model: { en: '3D model', hi: '3D मॉडल', in: HOME },
  settings: { en: 'Settings', hi: 'सेटिंग', in: HOME },
  plant: { en: 'Plant building, sample job', hi: 'प्लांट बिल्डिंग, सैंपल जॉब', in: HOME },
  qrSheets: { en: 'QR sheets', hi: 'QR शीट', in: HOME },
  units: { en: 'Planned units', hi: 'प्लान की यूनिट', in: HOME },
  records: { en: 'Records', hi: 'रिकॉर्ड', in: HOME },

  // settings (web/src/ui/Privacy.tsx and web/src/ui/setup/privacy.ts)
  kept: { en: 'Kept and not kept', hi: 'क्या रखा जाता है, क्या नहीं', in: PRIVACY },
  keptNoAccount: { en: 'No account, name or location.', hi: 'कोई अकाउंट, नाम या लोकेशन नहीं।', in: PRIVACY },
  keptReencoded: { en: 'Photos are re-encoded on arrival.', hi: 'फ़ोटो पहुँचते ही दोबारा एनकोड होती है।', in: PRIVACY },
  keptLive: { en: 'The live view never leaves the phone, only the frame you send.', hi: 'लाइव व्यू फ़ोन से बाहर नहीं जाता, सिर्फ़ वह फ़्रेम जो आप भेजते हैं।', in: PRIVACY },
  keptDays: { en: 'Checks are deleted after {days} days.', hi: 'जाँचें {days} दिन बाद मिट जाती हैं।', in: PRIVACY },
  keptNoModel: {
    en: 'On this server no AI model is connected, so no picture is sent anywhere.',
    hi: 'इस सर्वर से कोई AI मॉडल नहीं जुड़ा है, इसलिए कोई तस्वीर कहीं नहीं भेजी जाती।',
    in: PRIVACY,
  },
  keptSentTo: {
    en: 'To make a check, close-ups cut from your photo and from the design picture are sent to {api}.',
    hi: 'जाँच के लिए आपकी फ़ोटो और डिज़ाइन के चित्र से काटे गए टुकड़े {api} को भेजे जाते हैं।',
    in: PRIVACY,
  },
  apiAnthropic: { en: 'Anthropic’s Claude API', hi: 'Anthropic के Claude API', in: PRIVACY_WORDS },
  apiGemini: { en: 'Google’s Gemini API', hi: 'Google के Gemini API', in: PRIVACY_WORDS },
  eraseOpen: { en: 'Erase my checks and issues', hi: 'मेरी जाँचें और इश्यू मिटाएँ', in: PRIVACY },
  eraseAsk: {
    en: 'Erase {c} and {i} now. Projects stay, so printed sheets keep working.',
    hi: '{c} और {i} अभी मिटाएँ। प्रोजेक्ट रहेंगे, ताकि छपी शीट काम करती रहें।',
    in: PRIVACY,
  },
  keep: { en: 'Keep', hi: 'रहने दें', in: PRIVACY },
  eraseNow: { en: 'Erase now', hi: 'अभी मिटाएँ', in: PRIVACY },
  erased: { en: 'Erased {c} and {i}.', hi: '{c} और {i} मिटाए गए।', in: PRIVACY },

  // the states (shared/words.ts)
  noChecks: { en: 'No checks yet', hi: 'अभी कोई जाँच नहीं', in: SHARED },
  noChecksDo: { en: 'Make the first one on the virtual site.', hi: 'पहली जाँच वर्चुअल साइट पर करें।', in: SHARED },
  offlineWhat: { en: 'No connection. Nothing was sent.', hi: 'कनेक्शन नहीं है। कुछ नहीं भेजा गया।', in: SHARED },
  offlineDo: { en: 'Move to where there is signal.', hi: 'जहाँ सिग्नल हो वहाँ जाएँ।', in: SHARED },
  tryAgain: { en: 'Try again', hi: 'फिर कोशिश करें', in: SHARED },
  notFound: { en: 'Page not found', hi: 'पेज नहीं मिला', in: SHARED },
  notFoundDo: { en: 'The link may be old.', hi: 'लिंक पुराना हो सकता है।', in: SHARED },
  goToStart: { en: 'Go to the start', hi: 'शुरुआत पर जाएँ', in: SHARED },
  serverWhat: { en: 'The server cannot be reached', hi: 'सर्वर तक पहुँच नहीं हो रही', in: SHARED },
  serverDo: { en: 'Wait a minute. Nothing was sent.', hi: 'एक मिनट रुकें। कुछ नहीं भेजा गया।', in: SHARED },
  loading: { en: 'Loading', hi: 'लोड हो रहा है', in: SHARED },
  /** What a check this browser does not own says under "Page not found" (web/src/ui/result/text.ts). */
  onlyThisBrowser: { en: 'Checks are visible only in the browser that made them.', hi: 'जाँच सिर्फ़ उसी ब्राउज़र में दिखती है जिसने उसे बनाया।', in: 'web/src/ui/result/text.ts' },
  /** A sheet the project does not have (web/src/ui/capture/words.ts). */
  noSheet: { en: 'This project has no sheet called {id}.', hi: 'इस प्रोजेक्ट में {id} नाम की कोई शीट नहीं है।', in: 'web/src/ui/capture/words.ts' },
  seeSheets: { en: 'See its sheets', hi: 'इसकी शीट देखें', in: 'web/src/ui/capture/words.ts' },

  // the server's own sentences (server/app.ts): English in both languages
  serverNoProject: { en: 'No project with this id. The link may be mistyped.', hi: 'No project with this id. The link may be mistyped.', in: SERVER },
  serverNoCheck: { en: 'No check with this id in this browser’s session.', hi: 'No check with this id in this browser’s session.', in: SERVER },
  serverNoRoute: { en: 'No such API route.', hi: 'No such API route.', in: SERVER },
} as const satisfies Record<string, Pin>;

export const S = {
  /** The kit's loading state: the page is not ready while this is on it. */
  busy: 'section.state[aria-busy="true"]',
  /** The five lines under "Kept and not kept" on the settings screen. */
  keptLines: 'ul.sh-kept > li',
  /** The status region that holds the notice after erasing. */
  erasedNotice: '[role="status"] p.notice',
  /** The state message of the kit, said to the screen reader as an alert. */
  alert: 'section.state[role="alert"]',
} as const;

/**
 * A project body as `POST /api/projects` takes it (`ProjectCreateSchema` in shared/api.ts): one frame of three bays by two, and
 * a sheet on column B2. The values are the sample block's; nothing in a test is read from them.
 */
export const PROJECT_BODY = {
  name: 'Harbour Court, Wing B',
  place: '',
  spec: {
    baysX: [3.6, 4.2, 3.6],
    baysZ: [4.0, 4.5],
    plinth: 0.45,
    storeyHeights: [3.0, 3.0, 3.0, 3.0],
    column: { x: 0.23, z: 0.45 },
    beam: { width: 0.23, depth: 0.45 },
    slabThickness: 0.125,
    wallThickness: 0.23,
    concreteGrade: 'M25',
    steelGrade: 'Fe 500D',
    columnBars: '4 nos. 16 mm + 4 nos. 12 mm',
    columnTies: '8 mm @ 150 c/c, 100 c/c near joints',
    beamBars: '2 nos. 16 mm top, 3 nos. 16 mm bottom',
    slabBars: '8 mm @ 150 c/c both ways',
    stage: { castStoreys: 2, columnsAbove: true, brickworkStoreys: 1, edgeProtection: true, scaffold: 'left', proppedBays: ['0:0', '1:0'] },
  },
  anchors: [{ node: 'B2', face: 'north', height: 1.2 }],
} as const;

/** Where the product keeps the projects this browser made: the `projects` key under its storage prefix (web/src/lib/project.ts). */
export const PROJECTS_KEY = 'setout.projects';
