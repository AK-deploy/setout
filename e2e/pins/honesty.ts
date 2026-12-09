/**
 * The words and selectors of honesty.e2e.ts that the shared pins and the other areas' pins do not hold.
 *
 * The test file types the same sentences in its own table `LABELS`, on purpose: it is the one file where a second, independent copy
 * is the point, so that a test cannot pass because someone reworded both the screen and the test. `W` here holds the same strings
 * with the file of the product that says them, and `e2e/static-check.ts` finds each of them there. The test file does not read
 * its sentences from this file.
 *
 * Where the finished code differs from the task as first written, the code is followed:
 *  - the rule table's words begin "From the rule table:" (revision 1.1, point 4), not "code table";
 *  - the pass reads "Seen built. Position and size not checked from this photo." (the repaired build); "No difference seen" is the
 *    first build's wording and is asserted to be on no screen;
 *  - the virtual site's placing line is "Outlines exact. On a photo: about {cm} cm at {m} m." (it carries the figure a photograph of
 *    that view would have), and a finding opened from it says "Ring: where the drawing puts it. Exact in a simulated view.";
 *    "Placing is exact in a simulated view." is not a sentence of the product;
 *  - the foot band of a finding says "Either can be undone." only; "Nothing is sent until you send it." is the line under the
 *    issue's foot band (revision 1, F4).
 */
import type { Pin } from '../words';

export const W = {
  noModelHead: { en: 'No AI model is connected.', hi: 'कोई AI मॉडल नहीं जुड़ा है।', in: 'shared/words.ts' },
  noModelRest: { en: 'Nothing looked at this picture.', hi: 'इस तस्वीर को किसी ने नहीं देखा।', in: 'shared/words.ts' },
  simulated: { en: 'Simulated site, drawn by code, not a photo.', hi: 'बनावटी साइट, कोड से बनी, फ़ोटो नहीं।', in: 'shared/words.ts' },
  simulatedExact: { en: 'Outlines exact. On a photo: about {cm} cm at {m} m.', hi: 'यहाँ आउटलाइन सटीक हैं। फ़ोटो पर: {m} m पर लगभग {cm} cm।', in: 'shared/words.ts' },
  ringSimulated: { en: 'Ring: where the drawing puts it. Exact in a simulated view.', hi: 'घेरा: ड्रॉइंग इसे यहाँ रखती है। बनावटी दृश्य में सटीक।', in: 'shared/words.ts' },
  outline: { en: 'Outlines within about {cm} cm at {m} m.', hi: '{m} m पर आउटलाइन लगभग {cm} cm के अंदर।', in: 'shared/words.ts' },
  visual: { en: 'Visual check, not a survey.', hi: 'यह देखकर की गई जाँच है, सर्वे नहीं।', in: 'shared/words.ts' },
  limitRepaired: { en: 'Checks whether each element is there, not where or how big.', hi: 'हर एलिमेंट है या नहीं, यह जाँचता है; कहाँ या कितना बड़ा, यह नहीं।', in: 'shared/words.ts' },
  notSignOff: { en: 'That is not a sign‑off.', hi: 'यह मंज़ूरी नहीं है।', in: 'shared/words.ts' },
  need: { en: '{n} of {total} need a person', hi: '{total} में से {n} को इंसान देखे', in: 'shared/words.ts' },
  needTail: { en: 'need a person', hi: 'को इंसान देखे', in: 'shared/words.ts' },
  restRepaired: { en: '{n} seen built. Position and size not checked. That is not a sign‑off.', hi: '{n} बने दिखे। जगह और साइज़ नहीं जाँचे गए। यह मंज़ूरी नहीं है।', in: 'shared/words.ts' },
  passSeen: { en: 'Seen built. Position and size not checked from this photo.', hi: 'बना हुआ दिखा। इस फ़ोटो से जगह और साइज़ नहीं जाँचे गए।', in: 'shared/words.ts' },
  noDifference: { en: 'No difference seen', hi: 'कोई अंतर नहीं दिखा', in: 'shared/messages.ts|shared/words.ts' },
  seenBuilt: { en: 'Seen built', hi: 'बना दिखा', in: 'shared/findings.ts|web/src/ui/status-words.ts' },
  cannotJudge: { en: 'Cannot judge', hi: 'तय नहीं हो सका', in: 'shared/findings.ts|web/src/ui/status-words.ts' },
  notAssessed: { en: 'Not assessed', hi: 'जाँचा नहीं गया', in: 'shared/findings.ts|web/src/ui/status-words.ts' },
  notAssessedCount: { en: '{n} not assessed.', hi: '{n} जाँचे नहीं गए।', in: 'shared/words.ts' },
  confidence: { en: 'Confidence', hi: 'भरोसा', in: 'shared/words.ts' },
  confirm: { en: 'Confirm', hi: 'पुष्टि करें', in: 'shared/words.ts' },
  falseAlarm: { en: 'False alarm', hi: 'ग़लत चेतावनी', in: 'shared/words.ts' },
  eitherUndone: { en: 'Either can be undone.', hi: 'दोनों बदले जा सकते हैं।', in: 'shared/words.ts' },
  nothingSent: { en: 'Nothing is sent until you send it.', hi: 'आपके भेजने तक कुछ नहीं जाता।', in: 'shared/words.ts' },
  saidModel: { en: '{model} saw:', hi: '{model} ने देखा:', in: 'shared/words.ts' },
  ruleTable: { en: 'From the rule table:', hi: 'नियम तालिका से:', in: 'shared/words.ts' },
  template: { en: 'Fixed template, not written by a model.', hi: 'तय टेम्पलेट, किसी मॉडल ने नहीं लिखा।', in: 'web/src/ui/sending/Draft.tsx' },
  sample: { en: 'Sample data', hi: 'सैंपल डेटा', in: 'shared/words.ts' },
  noModelRow: { en: 'No model: nothing was checked.', hi: 'मॉडल नहीं: कुछ जाँचा नहीं गया।', in: 'web/src/ui/result/text.ts' },
  /** The project line of the equipment job: the pages that draw it from the job's file write it in English in both languages. */
  projectPlant: { en: 'Plant building, sample job', hi: 'Plant building, sample job', in: 'examples/plant-building/job.json' },
} as const satisfies Record<string, Pin>;

export const S = {
  /** A quotation: the model's words are the only text a page puts in one. */
  quote: 'q',
  /** What a row of the list of checks says it holds (a count, or that no model looked). */
  rowCount: '.cl-n',
} as const;
