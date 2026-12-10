import type { Pin } from '../words';

/**
 * The words and selectors of the start page, Settings, the measured page, the list of checks when it is empty and the kit's
 * states (start.e2e.ts). They sit here so that the shared files stay as they are. Where the finished code differs from the task
 * as first written, the code is followed:
 *  - the start page has no sentence: a picture, the name, the sample job, six places and two keys (web/src/ui/Home.tsx);
 *  - Settings is three rows (language, what was measured, erasing); its sentences moved to the measured page
 *    (web/src/ui/start/measured.ts), and erasing is said in two counts ("1 check, 3 issues") on the row and in the keys
 *    Erase now | Keep of the title block (web/src/ui/Privacy.tsx);
 *  - the notice after erasing is the tick on the eraser's row, a status whose words are for a screen reader (`.set-done`), and
 *    it says "Erased {c} and {i}." with each count said as "1 check" or "3 checks" (`countPhrase` in web/src/ui/setup/privacy.ts);
 *  - a check this browser does not own, an unknown model page and an unknown sheets page end on the kit's own "Page not found"
 *    (the screens turn a 404 into it); the server's sentence is shown in an `h2` marked `lang="en"` where the finished page shows
 *    the message (an unknown project on the camera page and on the planned-units page), and a sheet that is not in the project
 *    says so in the page's language.
 */

const HOME = 'web/src/ui/Home.tsx';
const RETURNING = 'web/src/ui/start/Returning.tsx';
const HERO = 'web/src/ui/start/Hero.tsx';
const JOB_BLOCK = 'web/src/ui/start/JobBlock.tsx';
const PRIVACY = 'web/src/ui/Privacy.tsx';
const MEASURED = 'web/src/ui/start/measured.ts';
const REVISION = 'web/src/ui/start/RevisionTable.tsx';
const SERVER = 'server/app.ts';
const SHARED = 'shared/words.ts';

export const W = {
  // the start page (web/src/ui/Home.tsx, web/src/ui/start/JobBlock.tsx)
  /** The start picture is one link, named with its number and the place it leads to. */
  heroLink: { en: '19, Virtual site', hi: '19, वर्चुअल साइट', in: HOME },
  /** The picture's own name (web/src/ui/start/Hero.tsx). */
  heroImage: {
    en: 'The virtual site from view P1, with the drawing laid over the building. Column B3 on the second floor is ringed, number 19: not built.',
    hi: 'वर्चुअल साइट, व्यू P1 से, बिल्डिंग पर ड्रॉइंग के साथ। दूसरी मंज़िल का कॉलम B3 घेरे में है, नंबर 19: नहीं बना।',
    in: HERO,
  },
  plant: { en: 'Plant building, sample job', hi: 'प्लांट बिल्डिंग, सैंपल जॉब', in: 'shared/place/sheet.ts' },
  checkUnit: { en: 'Check a unit', hi: 'यूनिट जाँचें', in: JOB_BLOCK },
  newProject: { en: 'New project', hi: 'नया प्रोजेक्ट', in: `${HOME}|${RETURNING}` },
  virtualSite: { en: 'Virtual site', hi: 'वर्चुअल साइट', in: SHARED },
  thisJob: { en: 'This job', hi: 'यह जॉब', in: JOB_BLOCK },
  places: { en: 'Places', hi: 'जगहें', in: JOB_BLOCK },
  qrSheets: { en: 'QR sheets', hi: 'QR शीट', in: JOB_BLOCK },
  units: { en: 'Units', hi: 'यूनिट', in: JOB_BLOCK },
  records: { en: 'Records', hi: 'रिकॉर्ड', in: JOB_BLOCK },
  checks: { en: 'Checks', hi: 'पिछली जाँचें', in: JOB_BLOCK },
  model: { en: '3D model', hi: '3D मॉडल', in: JOB_BLOCK },
  settings: { en: 'Settings', hi: 'सेटिंग', in: JOB_BLOCK },

  // settings (web/src/ui/Privacy.tsx)
  whatMeasured: { en: 'What was measured', hi: 'क्या नापा गया', in: MEASURED },
  checksAndIssues: { en: 'Checks and issues', hi: 'जाँचें और इश्यू', in: PRIVACY },
  erase: { en: 'Erase', hi: 'मिटाएँ', in: PRIVACY },
  keep: { en: 'Keep', hi: 'रहने दें', in: PRIVACY },
  eraseNow: { en: 'Erase now', hi: 'अभी मिटाएँ', in: PRIVACY },
  erased: { en: 'Erased {c} and {i}.', hi: '{c} और {i} मिटाए गए।', in: PRIVACY },

  // the measured page (web/src/ui/start/measured.ts): the four titles, and two of its notes
  titleLimits: { en: 'Limits', hi: 'सीमाएँ', in: MEASURED },
  titleKept: { en: 'Kept', hi: 'रखा गया', in: MEASURED },
  titleNotKept: { en: 'Not kept', hi: 'नहीं रखा', in: MEASURED },
  titleSentOn: { en: 'Sent on', hi: 'आगे भेजा', in: MEASURED },
  noteNoAccount: { en: 'No account, name or location.', hi: 'कोई अकाउंट, नाम या लोकेशन नहीं।', in: MEASURED },
  noteDays: { en: 'Checks are deleted after {days} days.', hi: 'जाँचें {days} दिन बाद मिट जाती हैं।', in: MEASURED },

  // the list of checks (web/src/ui/start/RevisionTable.tsx)
  when: { en: 'When', hi: 'कब', in: REVISION },
  view: { en: 'View', hi: 'व्यू', in: REVISION },
  result: { en: 'Result', hi: 'नतीजा', in: REVISION },

  // the states (shared/words.ts)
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
  /** The status that says what was erased: the tick on the eraser's row, with its words for a screen reader. */
  erasedNotice: '.set-done[role="status"]',
  /** The state message of the kit, said to the screen reader as an alert. */
  alert: 'section.state[role="alert"]',
  /** The name, drawn with the survey point as its o: the start page's one h1. */
  wordmark: '.wm',
  /** The start picture: the svg inside the link that leads to the virtual site (web/src/ui/start/Hero.tsx). */
  hero: '.hero',
  /** A job as a title block: its picture and name, and the key that checks (web/src/ui/start/JobBlock.tsx). */
  job: '.jobb',
  jobGo: '.jobb-go',
  /** The three rows of Settings; the row of what was measured is one link; the build number is in the title block's mark cell. */
  settingsRows: 'ul.rows.set > li',
  measuredGo: 'a.set-go',
  /** The measured page: a title and its numbered notes, four times (web/src/ui/start/Notes.tsx). */
  notesTitle: 'h2.notes-h',
  notes: 'ol.notes > li',
  /** The list of checks: a ruled empty row (web/src/ui/start/RuledSchedule.tsx), and a real row of the table. */
  ghostRow: 'tr.gz',
  realRow: 'table.rev tbody tr:not(.gz)',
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
