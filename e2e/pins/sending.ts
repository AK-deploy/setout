/**
 * The words and selectors of the three sending pages that the shared pins do not hold: the issue (`/checks/:id?n=<n>&issue=1`),
 * the sent state (`?n=<n>&sent=1`) and the day report (`/checks?report=<project>`), all in `web/src/ui/sending/`, and of the two
 * messages they carry (`shared/messages.ts`, `server/text.ts`). The three pages stand on the sheet (`web/src/ui/sending/sheet.css`,
 * class `sd`): the message is a field, Copy (paper) and Send (inked) are the keys of the title block, the sent state is ruled rows
 * with their times. Where the finished code differs from the task as first written, the code is followed:
 *  - the page says nothing about who wrote the draft and nothing about what is or is not sent: those lines and their words are gone;
 *  - the messages carry no line "Confirm on site." any more (`issueMessage` and `reportMessage` of shared/messages.ts write none);
 *  - the headline of the day report is the message's own, "{n} of {total} need a person" / "{total} में से {n} को इंसान देखे"
 *    (`needLine` of shared/words.ts); the result page's headline has other Hindi words and is pinned in `e2e/words.ts`;
 *  - the assignee field has no placeholder: its name is shown by the field's own label;
 *  - the pass line of the day report is the repaired build's, "Seen built: {n}. Position and size not checked.", because
 *    `REPAIRED` is true; the first build's "No difference seen" is not on any report;
 *  - the draft is always laid in the field's edge (`.msg--field`), in reading as well as in editing; what changes with "Edit" is
 *    that a `textarea` stands in place of the text;
 *  - the issue's description line ("A photo check flagged this element as not built.") is one fixed English sentence in both
 *    languages: `seenSentence()` has no Hindi;
 *  - the line "To do:" of the day report carries the barricade sentence (English in both languages: no Hindi for it is
 *    approved) and the structural sentence (worded in both);
 *  - a check made with no model is counted apart by the page as "No model: {n}" ("मॉडल नहीं जुड़ा: {n}") under the message;
 *  - after WhatsApp was opened the sent page is ruled rows: "Confirmed" (when the finding was confirmed), "WhatsApp opened" with the
 *    time, then the small key "Mark as sent" and, once pressed, the row "Marked as sent" with the time; it stands on the sent page only.
 * Words of the shared pins (`e2e/words.ts`) and of the finding's pins (`e2e/pins/finding.ts`) are not repeated here.
 */
import type { Pin } from '../words';

export const W = {
  // the pages (web/src/ui/sending/)
  crewLanguage: { en: 'Crew language', hi: 'क्रू की भाषा', in: 'web/src/ui/sending/Draft.tsx' },
  edit: { en: 'Edit', hi: 'एडिट करें', in: 'web/src/ui/sending/Draft.tsx' },
  done: { en: 'Done', hi: 'हो गया', in: 'web/src/ui/sending/Draft.tsx' },
  issueTitle: { en: 'Issue for the crew', hi: 'क्रू के लिए इश्यू', in: 'web/src/ui/sending/IssuePage.tsx' },
  assignTo: { en: 'Assign to', hi: 'किसे सौंपें', in: 'web/src/ui/sending/IssuePage.tsx' },
  dayReport: { en: 'Day report', hi: 'दिन की रिपोर्ट', in: 'web/src/ui/sending/ReportPage.tsx' },
  date: { en: 'Date', hi: 'तारीख', in: 'web/src/ui/sending/ReportPage.tsx' },
  noModelCount: { en: 'No model: {n}', hi: 'मॉडल नहीं जुड़ा: {n}', in: 'web/src/ui/sending/ReportPage.tsx' },

  // the rows of the sent state (SentPage.tsx): the label of each row, and the small key
  confirmedRow: { en: 'Confirmed', hi: 'पुष्टि हुई', in: 'web/src/ui/sending/SentPage.tsx' },
  openedRow: { en: 'WhatsApp opened', hi: 'WhatsApp खुला', in: 'web/src/ui/sending/SentPage.tsx' },
  markSent: { en: 'Mark as sent', hi: 'भेजा हुआ मार्क करें', in: 'web/src/ui/sending/SentPage.tsx' },
  markedRow: { en: 'Marked as sent', hi: 'भेजा हुआ मार्क किया', in: 'web/src/ui/sending/SentPage.tsx' },
  /** The day of a time that is today, before the clock ("Today 3:42 pm"): the value of the confirmed row (whenShort of web/src/ui/result/format.ts). */
  today: { en: 'Today', hi: 'आज', in: 'web/src/ui/result/format.ts' },

  // the keys of the title block (Draft.tsx `SendKeys`: Copy on paper, Send inked and last)
  send: { en: 'Send', hi: 'भेजें', in: 'web/src/ui/sending/Draft.tsx' },
  copy: { en: 'Copy', hi: 'कॉपी करें', in: 'shared/words.ts' },

  // the lines of the messages (shared/messages.ts); `{name}` is the product's name
  siteCheck: { en: '{name} site check. {project}, {date}.', hi: '{name} साइट जाँच। {project}, {date}।', in: 'shared/messages.ts' },
  dayHead: { en: '{name} site check, day report. {project}, {date}.', hi: '{name} साइट जाँच, दिन की रिपोर्ट। {project}, {date}।', in: 'shared/messages.ts' },
  severityHigh: { en: 'High severity', hi: 'गंभीर', in: 'shared/messages.ts' },
  standard: { en: 'Standard: ', hi: 'स्टैंडर्ड: ', in: 'shared/messages.ts' },
  confirmedState: { en: 'Confirmed by a person.', hi: 'इंसान ने पुष्टि की।', in: 'shared/messages.ts' },
  notConfirmedState: { en: 'Not yet confirmed by a person.', hi: 'इंसान ने अभी पुष्टि नहीं की।', in: 'shared/messages.ts' },
  todo: { en: 'To do: ', hi: 'करना है: ', in: 'shared/messages.ts' },
  assignLine: { en: 'Assign to: ', hi: 'किसे सौंपें: ', in: 'shared/messages.ts' },
  checkId: { en: 'Check {id}', hi: 'जाँच {id}', in: 'shared/messages.ts' },
  checked: { en: '{n} elements checked.', hi: '{n} एलिमेंट जाँचे गए।', in: 'shared/messages.ts' },
  safetyCount: { en: 'Safety: {n}', hi: 'सेफ़्टी: {n}', in: 'shared/messages.ts' },
  differencesCount: { en: 'Differences: {n}', hi: 'अंतर: {n}', in: 'shared/messages.ts' },
  cannotJudge: { en: 'Cannot judge: {c}. Not assessed: {n}.', hi: 'तय नहीं हो सका: {c}। जाँचा नहीं गया: {n}।', in: 'shared/messages.ts' },
  demoCheck: { en: '{name} demo check on the virtual site. {project}, {date}.', hi: '{name} डेमो जाँच, वर्चुअल साइट पर। {project}, {date}।', in: 'shared/messages.ts' },
  demoInReport: { en: 'Includes demo checks on the virtual site.', hi: 'इसमें वर्चुअल साइट की डेमो जाँचें शामिल हैं।', in: 'shared/messages.ts' },
  passBuilt: { en: 'Seen built: {n}. Position and size not checked.', hi: 'बना हुआ दिखा: {n}। जगह और साइज़ नहीं जाँचे गए।', in: 'shared/messages.ts' },

  // the headline of the day report, the message's own words (needLine of shared/words.ts); one element has its own line
  needMessage: { en: '{n} of {total} need a person', hi: '{total} में से {n} को इंसान देखे', in: 'shared/words.ts' },
  needOneMessage: { en: '1 of {total} needs a person', hi: '{total} में से 1 को इंसान देखे', in: 'shared/words.ts' },

  // the sentences the server's template writes (server/text.ts); the ones with no Hindi are English in both
  seenMissing: { en: 'A photo check flagged this element as not built.', hi: 'A photo check flagged this element as not built.', in: 'server/text.ts' },
  actToday: {
    en: 'Inspect on site today and report to the structural engineer or safety officer before work continues here.',
    hi: 'आज साइट पर देखें। यहाँ काम आगे बढ़ने से पहले स्ट्रक्चरल इंजीनियर या सेफ़्टी ऑफ़िसर को बताएँ।',
    in: 'server/text.ts',
  },
  actBarricade: {
    en: 'Barricade and make safe every fall hazard listed under Safety before work resumes near it.',
    hi: 'Barricade and make safe every fall hazard listed under Safety before work resumes near it.',
    in: 'server/text.ts',
  },
  actStructural: {
    en: 'Send the structural deviations to the structural engineer and hold the next pour in those bays.',
    hi: 'स्ट्रक्चर के अंतर स्ट्रक्चरल इंजीनियर को भेजें और उन बे में अगली ढलाई रोकें।',
    in: 'server/text.ts',
  },

  // what the server says when there is nothing to draft (server/app.ts); English in both languages
  nothingPass: {
    en: 'No difference was seen on this element, so there is no issue to draft.',
    hi: 'No difference was seen on this element, so there is no issue to draft.',
    in: 'server/app.ts',
  },
  nothingDismissed: {
    en: 'This finding was marked a false alarm, so there is no issue to draft.',
    hi: 'This finding was marked a false alarm, so there is no issue to draft.',
    in: 'server/app.ts',
  },
} as const satisfies Record<string, Pin>;

export const S = {
  /** The draft laid in a field's edge, and the `textarea` that stands in the text's place while it is edited. */
  field: '.msg--field',
  editor: '.msg--field textarea',
  /** The finding's name and place in the head of the issue and the sent state (the plate stands beside it). */
  name: '.sd-name',
  /** The two fields under the message: crew language and assignee (issue), or date and crew language above it (report). */
  fields: '.sd-fields',
  /** The date the report is for, as the page writes it (the lettered value; the date input over it is invisible). */
  dateShown: '.sd-date .fig',
  /** The ruled rows of the sent state, in the order the page says them: one row each, then the label and the value of each. */
  sentRows: 'ul.rows.sd-rows > li',
  sentLabel: 'ul.rows.sd-rows > li > .lab',
  sentValue: 'ul.rows.sd-rows > li > .val',
} as const;

/** The twelve languages of the crew's select, in the order of `shared/languages.ts`, with the text of each option. */
export const CREW = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिन्दी Hindi' },
  { code: 'mr', label: 'मराठी Marathi' },
  { code: 'gu', label: 'ગુજરાતી Gujarati' },
  { code: 'bn', label: 'বাংলা Bengali' },
  { code: 'ta', label: 'தமிழ் Tamil' },
  { code: 'te', label: 'తెలుగు Telugu' },
  { code: 'kn', label: 'ಕನ್ನಡ Kannada' },
  { code: 'ml', label: 'മലയാളം Malayalam' },
  { code: 'pa', label: 'ਪੰਜਾਬੀ Punjabi' },
  { code: 'or', label: 'ଓଡ଼ିଆ Odia' },
  { code: 'ur', label: 'اردو Urdu' },
] as const;

/** The mark that ends a sentence of a message, by the language of the message. */
export const STOP = { en: '.', hi: '।' } as const;

/** The names of the product that no message may hold. */
export const OLD_NAME = ['Pramaan', 'प्रमाण'] as const;

/** The month names of the English date line, a fixed list as in the product (the browser and Node do not agree on "Sep"). */
export const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
