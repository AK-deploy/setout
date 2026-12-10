/**
 * The words and selectors of honesty.e2e.ts that the shared pins and the other areas' pins do not hold.
 *
 * The test file types the same sentences in its own table `LABELS`, on purpose: it is the one file where a second, independent copy
 * is the point, so that a test cannot pass because someone reworded both the screen and the test. `W` here holds the same strings
 * with the file of the product that says them, and `e2e/static-check.ts` finds them there. The test file does not read
 * its sentences from this file.
 *
 * The owner retired most of the sentences this file used to pin (the limits under a picture, "Simulated site, drawn by code, not a
 * photo.", "Visual check, not a survey.", "That is not a sign-off.", "Either can be undone.", "Nothing is sent until you send it.",
 * the line that says who wrote a draft, the tag "Sample data"). Their facts are carried where they now live: by the eye's name on a
 * pass, by the words "Virtual site" on the cut switch and the sheet's title block, by the Details sheet and by the measured page. Those
 * sentences are typed in the test file only, as words no screen says; they are not pinned here, because no product file holds them.
 *
 * Where the finished code differs from the task as first written, the code is followed:
 *  - the pass reads "Seen built. Position and size not checked from this photo." and stands in two places only: the pass's row on the
 *    Details sheet of a finding and the measured page (`measuredPass`); the eye's name on the result and on a pass's sheet is the
 *    shorter "Seen built. Position and size not checked." (`seenName`);
 *  - "No difference seen" is the first build's wording and is asserted to be on no screen; no product file holds it any more, so it is
 *    typed in the test file only and not pinned here;
 *  - the rows of the Details sheet are labelled with the words of the fixed list without their colon ("{model} saw", "From the rule
 *    table"); the Details of a whole check draws the placement line with its centimetres (a "Placement" row), so the uploaded photograph's
 *    limit is pinned there (`placementLabel`, `placement`) and not on the measured page;
 *  - the sample job's name is the job's own: in Hindi the start page, the records and the unit pages write "प्लांट बिल्डिंग, सैंपल जॉब"
 *    (`SAMPLE_JOB_NAME` of shared/place/sheet.ts), so `projectPlant` is pinned there and not in the job's file;
 *  - the start page names the 3D model page by its place cell, "3D model": that is the one word of "model" the page says (`model3d`);
 *  - a count of 1 reads "1 of {total} needs a person" (`needOne`);
 *  - no page says "{n} not assessed." with a full stop; the row says "{n} not assessed" (`notAssessedCount`).
 */
import type { Pin } from '../words';

export const W = {
  noModelHead: { en: 'No AI model is connected.', hi: 'कोई AI मॉडल नहीं जुड़ा है।', in: 'shared/words.ts' },
  noModelRest: { en: 'Nothing looked at this picture.', hi: 'इस तस्वीर को किसी ने नहीं देखा।', in: 'shared/words.ts' },

  /** The eye's name: the whole sentence a screen reader hears for the eye and the struck ruler. No screen shows it as text. */
  seenName: { en: 'Seen built. Position and size not checked.', hi: 'बना दिखा। जगह और साइज़ की जाँच नहीं हुई।', in: 'web/src/ui/result/sheet-words.ts' },
  /** The first cell of the cut switch of a check made on the virtual site, and the first line of its sheet. */
  virtualSite: { en: 'Virtual site', hi: 'वर्चुअल साइट', in: 'shared/words.ts' },
  /** The headline of a result: the poster numeral and the rest, named as one sentence. */
  need: { en: '{n} of {total} need a person', hi: '{total} में से {n} ख़ुद देखें', in: 'web/src/ui/result/sheet-words.ts' },
  needOne: { en: '1 of {total} needs a person', hi: '{total} में से 1 ख़ुद देखें', in: 'web/src/ui/result/sheet-words.ts' },
  seenWords: { en: 'seen built', hi: 'बने दिखे', in: 'web/src/ui/result/sheet-words.ts' },
  seenBuilt: { en: 'Seen built', hi: 'बना दिखा', in: 'shared/findings.ts|web/src/ui/status-words.ts' },
  cannotJudge: { en: 'Cannot judge', hi: 'तय नहीं हो सका', in: 'shared/findings.ts|web/src/ui/status-words.ts' },
  notAssessed: { en: 'Not assessed', hi: 'जाँचा नहीं गया', in: 'shared/findings.ts|web/src/ui/status-words.ts' },
  notAssessedCount: { en: '{n} not assessed', hi: '{n} जाँचे नहीं गए', in: 'shared/words.ts' },
  notAssessedCalls: { en: 'The model did not answer {f} of {c} calls.', hi: 'मॉडल ने {c} में से {f} बार जवाब नहीं दिया।', in: 'shared/words.ts' },
  confirm: { en: 'Confirm', hi: 'पुष्टि करें', in: 'shared/words.ts' },
  falseAlarm: { en: 'False alarm', hi: 'ग़लत चेतावनी', in: 'shared/words.ts' },
  undo: { en: 'Undo', hi: 'वापस लें', in: 'shared/words.ts' },
  confirmedStamp: { en: 'Confirmed', hi: 'पुष्टि हुई', in: 'web/src/ui/result/sheet-words.ts' },
  noModelRow: { en: 'No model: nothing was checked.', hi: 'मॉडल नहीं: कुछ जाँचा नहीं गया।', in: 'web/src/ui/result/text.ts|web/src/ui/start/RevisionTable.tsx' },

  /** The Details sheet reads these two; the row's label is the sentence without its colon. */
  saidModel: { en: '{model} saw:', hi: '{model} ने देखा:', in: 'shared/words.ts' },
  ruleTable: { en: 'From the rule table:', hi: 'नियम तालिका से:', in: 'shared/words.ts' },
  /** The first words of the rule table's row on the Details sheet: the severity as a sentence, then the reason and the standards. */
  severityHigh: { en: 'High severity.', hi: 'गंभीर।', in: 'web/src/ui/status-words.ts' },
  /** The label and the sentence of the Details of a whole check that was made from a photograph (the only place its centimetres are drawn). */
  placementLabel: { en: 'Placement', hi: 'जगह का अनुमान', in: 'web/src/ui/result/text.ts' },
  placement: {
    en: 'One {mm} mm code seen from {d} m. Outlines about {cm} cm off at {m} m.',
    hi: '{d} m से दिखा एक {mm} mm का कोड। {m} m पर रेखाएँ लगभग {cm} cm हट सकती हैं।',
    in: 'web/src/ui/result/text.ts',
  },
  /** What a pass's row says on the Details sheet of a finding, and then its outline sentence. */
  passOutline: {
    en: 'The outline is placed within about {cm} cm, so a smaller shift cannot be seen here even by eye.',
    hi: 'आउटलाइन लगभग {cm} cm के अंदर रखी गई है, इसलिए इससे छोटा खिसकाव यहाँ आँख से भी नहीं दिखेगा।',
    in: 'shared/words.ts',
  },

  /** The two notes of the measured page that the screens no longer say. */
  measuredSeen: { en: 'Seen by eye. A model looked at the photo. Nothing was measured.', hi: 'देखकर बताया गया। मॉडल ने फ़ोटो देखी। कुछ नापा नहीं गया।', in: 'shared/unit/words.ts' },
  measuredPass: { en: 'Seen built. Position and size not checked from this photo.', hi: 'बना हुआ दिखा। इस फ़ोटो से जगह और साइज़ नहीं जाँचे गए।', in: 'shared/words.ts' },
  limitsTitle: { en: 'Limits', hi: 'सीमाएँ', in: 'web/src/ui/start/measured.ts' },

  /** The issue page: the two keys, and the server's own sentence when a model was asked and gave nothing usable (English in both languages). */
  copy: { en: 'Copy', hi: 'कॉपी करें', in: 'shared/words.ts' },
  send: { en: 'Send', hi: 'भेजें', in: 'web/src/ui/sending/Draft.tsx' },
  draftFailure: { en: 'The model’s answer could not be used.', hi: 'The model’s answer could not be used.', in: 'server/text.ts' },

  /** The start page's one word of "model": the place cell that opens the 3D model. */
  model3d: { en: '3D model', hi: '3D मॉडल', in: 'web/src/ui/start/JobBlock.tsx' },
  /** The sample job as the pages that name it write it. */
  projectPlant: { en: 'Plant building, sample job', hi: 'प्लांट बिल्डिंग, सैंपल जॉब', in: 'shared/place/sheet.ts' },
} as const satisfies Record<string, Pin>;

export const S = {
  /** A quotation: the model's words are the only text a page puts in one. */
  quote: 'q',
  /** A row of the Details sheet's schedule: its label and its value (web/src/ui/result/RecordSheet.tsx, web/src/ui/kit/Rows.tsx). */
  recRow: '.rec-rows > div',
  recLabel: 'dt.lab',
  recValue: 'dd.val',
  /** A figure, lettered (a count on a group's head). */
  fig: '.fig',
  /** The row that says what was not assessed, and the elements behind its plus (web/src/ui/result/ResultParts.tsx). */
  naRow: '.seenfold.na',
  naItems: '.elinks li',
  /** The list of checks: a real row of the table, its cells, and the mark of a check made with no model (web/src/ui/start/RevisionTable.tsx). */
  checkRow: 'table.rev tbody tr:not(.gz)',
  cell: 'td',
  noModelTag: '.tag-none',
  /** The name of a job on the start page's job block (web/src/ui/start/JobBlock.tsx). */
  jobName: '.jobb-name .t-title',
  /** The message of the issue page, laid in a field's edge. */
  messageField: '.msg--field',
  /** The measured page: a title and its numbered notes (web/src/ui/start/Notes.tsx). */
  noteHead: 'h2.notes-h',
  notesList: 'ol.notes',
  note: 'ol.notes > li',
} as const;
