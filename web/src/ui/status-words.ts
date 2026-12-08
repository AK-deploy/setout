import { confidenceBand, type ConfidenceBand, type Finding, HANDOFF_REASON, type HandoffReasonKey, type FindingStatus, isDeviation, STATUS_LABEL, type Severity } from '../../../shared/findings';
import { useT } from '../lib/i18n';

/** The Hindi word of each status. The English words are STATUS_LABEL in shared/findings.ts. */
export const STATUS_HI: Record<FindingStatus, string> = {
  as_designed: 'कोई अंतर नहीं दिखा',
  missing: 'नहीं बना',
  shifted: 'जगह से हटा',
  different: 'ड्रॉइंग से अलग',
  cannot_judge: 'तय नहीं हो सका',
  not_assessed: 'जाँचा नहीं गया',
};

/** The level word of each severity, English then Hindi. "severity" / "गंभीरता" follows it. */
export const SEVERITY_TEXT: Record<Severity, [string, string]> = {
  high: ['High', 'गंभीर'],
  medium: ['Medium', 'मध्यम'],
  low: ['Low', 'कम'],
  none: ['', ''],
};

export function useStatusText() {
  const { t } = useT();
  return (status: FindingStatus) => t(STATUS_LABEL[status], STATUS_HI[status]);
}

/** The sentence that names a finding's severity, English then Hindi. */
export const SEVERITY_SENTENCE: Record<'high' | 'medium' | 'low', [string, string]> = {
  high: ['High severity.', 'गंभीर।'],
  medium: ['Medium severity.', 'मध्यम गंभीरता।'],
  low: ['Low severity.', 'कम गंभीरता।'],
};

/** The word of each confidence band, English then Hindi. */
export const CONFIDENCE_BAND_TEXT: Record<ConfidenceBand, [string, string]> = {
  high: ['high', 'ऊँचा'],
  medium: ['medium', 'मध्यम'],
  low: ['low', 'कम'],
};

/** "Confidence high, 0.96": the band word and the number, in the chosen language. */
export function useConfidenceText() {
  const { t } = useT();
  return (confidence: number) => {
    const [en, hi] = CONFIDENCE_BAND_TEXT[confidenceBand(confidence)];
    const v = confidence.toFixed(2);
    return t(`Confidence ${en}, ${v}`, `भरोसा ${hi}, ${v}`);
  };
}

/**
 * What the second look said, English then Hindi. `notSettled` is the sentence of `looks_not_settled`, said for a second
 * look that did not finish and for 'unsure' on a check stored earlier. No Hindi for it has been approved: the Hindi side
 * repeats the English, a named exception of the copy lint until the owner supplies the Hindi.
 */
export const SECOND_LOOK_TEXT: Record<'agreed' | 'disagreed' | 'notSettled' | 'none', [string, string]> = {
  agreed: ['Two looks agree', 'दोनों जाँच सहमत'],
  disagreed: ['Two looks disagree', 'दोनों जाँच सहमत नहीं'],
  notSettled: [HANDOFF_REASON.looks_not_settled, HANDOFF_REASON.looks_not_settled],
  none: ['No second look', 'दूसरी जाँच नहीं हुई'],
};

/** The second-look words of a finding. Raised, cleared, and "none" on a pass have no words. */
export function secondLookWords(f: Pick<Finding, 'status' | 'secondLook'>): [string, string] | undefined {
  if (f.secondLook === 'agreed') return SECOND_LOOK_TEXT.agreed;
  if (f.secondLook === 'disagreed') return SECOND_LOOK_TEXT.disagreed;
  if (f.secondLook === 'unfinished' || f.secondLook === 'unsure') return SECOND_LOOK_TEXT.notSettled;
  if (f.secondLook === 'none' && isDeviation(f.status)) return SECOND_LOOK_TEXT.none;
  return undefined;
}

/**
 * The Hindi of the handoff reasons that have it in the wording files. A key with no entry is shown in English,
 * marked lang="en".
 */
export const HANDOFF_REASON_HI: Partial<Record<HandoffReasonKey, string>> = {
  one_look_sure: 'एक जाँच में अंतर दिखा। दूसरी जाँच नहीं हुई। फ़ोटो से की गई जाँच इसे नाप नहीं सकती।',
  one_look_unsure: 'एक जाँच में अंतर दिखा, पर ऊँचे भरोसे के साथ नहीं। दूसरी जाँच नहीं हुई।',
};
