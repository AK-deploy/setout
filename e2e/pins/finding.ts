/**
 * The words and selectors of one finding on the phone (`/checks/:id?n=<n>`, under 1024 px) that the shared pins do not hold.
 * Where the finished code differs from the task as first written, the code is followed:
 *  - the site and the drawing are side by side, each named by a small tab, and there is no switch (no "pressed" state);
 *  - the confidence line is the band word and "seen by eye", and the second look is the line under it ("Two looks agree" and
 *    the like), so no sentence joins them;
 *  - the rule table's words begin "From the rule table:" (not "code table");
 *  - the foot band under the decisions says "Either can be undone." only: "Nothing is sent until you send it." belongs to the
 *    issue page (REVISION-1, F4);
 *  - a second look that settled nothing ('unsure') says the not-settled sentence under the confidence line, in English in both
 *    languages, because no Hindi for it has been approved;
 *  - a decision (BT-10): the decided line is "Confirmed {time}" ("पुष्टि हुई, {time}"), a dismissal "False alarm, off the day report" with
 *    its clock beside it, and Undo is a text button inside the line; after a decision the foot band holds "Next: {n}" and "Draft the
 *    issue" (after a confirmation) or "Next: {n}" alone (after a dismissal), with no line under them; a decision the server refuses
 *    is a notice with role alert under the finding ("The decision could not be saved." and the server's message), the buttons stay;
 *  - the pass is "Seen built" (the repaired build), with the sentence of what was not checked and the outline sentence.
 */
import type { Pin } from '../words';

export const W = {
  back: { en: 'Back', hi: 'वापस', in: 'shared/words.ts' },
  confidence: { en: 'Confidence', hi: 'भरोसा', in: 'shared/words.ts' },
  checkAgain: { en: 'Check again', hi: 'फिर से जाँचें', in: 'shared/words.ts' },
  stripAria: { en: 'The ones that need a person, worst first', hi: 'जिन्हें इंसान देखे, सबसे गंभीर पहले', in: 'shared/words.ts' },
  planAria: { en: 'Key plan: {grid}', hi: 'की-प्लान: {grid}', in: 'shared/words.ts' },
  evGroup: { en: 'Evidence: the site and the drawing, side by side', hi: 'सबूत: साइट और ड्रॉइंग, साथ-साथ', in: 'shared/words.ts' },
  evAltSite: { en: 'The site around {what}, ringed where the drawing puts it.', hi: '{what} के आसपास की साइट, घेरा वहाँ जहाँ ड्रॉइंग इसे रखती है।', in: 'shared/words.ts' },
  evAltDrawing: { en: 'The drawing from the same spot, {what} ringed.', hi: 'उसी जगह से ड्रॉइंग, {what} पर घेरा।', in: 'shared/words.ts' },
  site: { en: 'Site', hi: 'साइट', in: 'shared/words.ts' },
  drawing: { en: 'Drawing', hi: 'ड्रॉइंग', in: 'shared/words.ts' },
  ringCaption: { en: 'Ring: where the drawing puts it, within about {cm} cm.', hi: 'घेरा: ड्रॉइंग इसे यहाँ रखती है, लगभग {cm} cm के अंदर।', in: 'shared/words.ts' },
  personAsk: { en: 'Confirm on site today, then tell the structural engineer or safety officer.', hi: 'आज साइट पर पुष्टि करें, फिर स्ट्रक्चरल इंजीनियर या सेफ्टी ऑफिसर को बताएँ।', in: 'shared/words.ts' },
  personAskCannot: { en: 'Check it on site, or photograph it from closer or another side and check again.', hi: 'साइट पर देखें, या पास से या दूसरी तरफ़ से फ़ोटो लेकर फिर से जाँचें।', in: 'shared/words.ts' },
  passSeen: { en: 'Seen built. Position and size not checked from this photo.', hi: 'बना हुआ दिखा। इस फ़ोटो से जगह और साइज़ नहीं जाँचे गए।', in: 'shared/words.ts' },
  passOutline: { en: 'The outline is placed within about {cm} cm, so a smaller shift cannot be seen here even by eye.', hi: 'आउटलाइन लगभग {cm} cm के अंदर रखी गई है, इसलिए इससे छोटा खिसकाव यहाँ आँख से भी नहीं दिखेगा।', in: 'shared/words.ts' },
  decidedBy: { en: 'Decided by:', hi: 'तय करने का आधार:', in: 'shared/words.ts' },
  kindColumn: { en: 'Column', hi: 'कॉलम', in: 'shared/words.ts' },
  secondFloor: { en: 'second floor', hi: 'दूसरी मंज़िल', in: 'shared/words.ts' },

  // the confidence line and the second look (web/src/ui/unit/repair/words.ts, web/src/ui/status-words.ts)
  confSeen: { en: 'Confidence {band}: seen by eye.', hi: 'भरोसा {band}: आँख से देखा।', in: 'web/src/ui/unit/repair/words.ts' },
  bandHigh: { en: 'high', hi: 'ऊँचा', in: 'web/src/ui/status-words.ts' },
  bandLow: { en: 'low', hi: 'कम', in: 'web/src/ui/status-words.ts' },
  looksAgree: { en: 'Two looks agree', hi: 'दोनों जाँच सहमत', in: 'web/src/ui/status-words.ts' },
  looksDisagree: { en: 'Two looks disagree', hi: 'दोनों जाँच सहमत नहीं', in: 'web/src/ui/status-words.ts' },
  basisTwo: {
    en: 'Two looks at a close-up of this element. Code does not measure position or size from a photo.',
    hi: 'इस एलिमेंट के क्लोज़-अप पर दो जाँच। कोड फ़ोटो से जगह या साइज़ नहीं नापता।',
    in: 'web/src/ui/unit/repair/words.ts',
  },
  basisOne: { en: 'One look at a close-up of this element.', hi: 'इस एलिमेंट के क्लोज़-अप पर एक जाँच।', in: 'web/src/ui/unit/repair/words.ts' },

  // the reasons a finding is handed to a person (shared/findings.ts); no Hindi for them is approved, so both sides are English
  notSettled: {
    en: 'The two looks did not both see a deviation, so no flag is raised and no pass is given.',
    hi: 'The two looks did not both see a deviation, so no flag is raised and no pass is given.',
    in: 'shared/findings.ts',
  },
  reasonPassLow: { en: 'The check passed this element, but with low confidence.', hi: 'The check passed this element, but with low confidence.', in: 'shared/findings.ts' },
  reasonNotAssessed: { en: 'The model gave no answer for this element.', hi: 'The model gave no answer for this element.', in: 'shared/findings.ts' },

  // the rule table's lines (web/src/ui/status-words.ts, web/src/ui/result/text.ts)
  severityHigh: { en: 'High severity.', hi: 'गंभीर।', in: 'web/src/ui/status-words.ts' },
  severityMedium: { en: 'Medium severity.', hi: 'मध्यम गंभीरता।', in: 'web/src/ui/status-words.ts' },
  whyColumnMissing: {
    en: 'A column that is not there leaves the beams and slab above it without their support. Stop loading that bay until the structural engineer has seen it.',
    hi: 'जो कॉलम नहीं बना, उसके ऊपर के बीम और स्लैब बिना सहारे के रह जाते हैं। स्ट्रक्चरल इंजीनियर के देखने तक उस बे पर लोड न डालें।',
    in: 'web/src/ui/result/text.ts',
  },
  sourcesAndRecord: { en: 'Sources and record', hi: 'स्रोत और रिकॉर्ड', in: 'web/src/ui/result/text.ts' },
  checkAgainFromHere: { en: 'Check again from here', hi: 'यहाँ से फिर जाँचें', in: 'web/src/ui/result/text.ts' },
  confirmOnSite: { en: 'Confirm on site', hi: 'साइट पर पुष्टि करें', in: 'web/src/ui/result/text.ts' },

  // deciding (web/src/ui/result/text.ts: decidedWords, nextWords, draftTheIssue, decisionNotSaved)
  // A confirmation says when: the machine's clock, "3:42 pm", in Latin digits in both languages. The Hindi puts a comma, not "पर", after the words.
  confirmedAt: { en: 'Confirmed {time}', hi: 'पुष्टि हुई, {time}', in: 'web/src/ui/result/text.ts' },
  falseAlarmDecided: { en: 'False alarm, off the day report', hi: 'ग़लत चेतावनी, रिपोर्ट से बाहर', in: 'web/src/ui/result/text.ts' },
  next: { en: 'Next: {n}', hi: 'अगला: {n}', in: 'web/src/ui/result/text.ts' },
  draftIssue: { en: 'Draft the issue', hi: 'इश्यू ड्राफ़्ट करें', in: 'web/src/ui/result/text.ts' },
  notSaved: { en: 'The decision could not be saved.', hi: 'निर्णय सहेजा नहीं जा सका।', in: 'web/src/ui/result/text.ts' },
} as const satisfies Record<string, Pin>;

export const S = {
  // A pin that is only used under a scope names what is inside the scope and never the scope itself: in a chained locator
  // (`top.locator(S.where)`) Playwright does not let the scope element match a part of the selector, so a pin that began
  // with the scope's own class matched nothing. `where`, `conf`, `evCell`, `tableWhy` and `tableStandard` are short on purpose.
  /** The name of the element, its place under it, and its outcome line (the outcome of a pass stands below, not in this block). */
  name: 'h1.name',
  where: 'p.q',
  outcome: '.outcome',
  /** The confidence line and the second-look line under the outcome. */
  conf: '.conf',
  /** The one-sentence reason, shown where the confidence and second-look lines do not already say it. */
  reasonLine: 'p.f-line',
  /** The pass's own sentence of what was not checked, with the outline sentence after it. */
  passLine: 'p.run',

  /** The pair of pictures: the group, each picture with its tab, and the one caption under them. */
  pair: '.pair',
  evCell: '.ev',
  evTab: '.pair .ev-tab',
  evImage: '.pair .ev img',
  caption: 'figcaption.ev-cap',

  /** The model's quoted words, and the rule table's three parts. */
  saidQuote: 'p.said q',
  tableSeverity: 'p.said b',
  tableWhy: '.said-why',
  tableStandard: '.said-std',

  /** The numbers that need a person: the open one, and the ones that cannot be judged. */
  stripCurrent: 'nav.strip a[aria-current]',
  stripCannot: 'nav.strip a[data-cannot]',

  /** "Sources and record": the line that opens it, and its terms and descriptions. */
  sourcesSummary: 'details.more > summary',
  sourcesTerm: 'details.more dt',
  sourcesDesc: 'details.more dd',

  /** The decided line: its words (a dismissal's clock stands beside them in `.q`). */
  decidedText: '.f-decided[data-decided] > span',
  decidedClock: '.f-decided[data-decided] .q',

  /** The small line inside a button of the foot band ("off the day report"). */
  buttonSub: 'small',
} as const;
