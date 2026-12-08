import { type FindingStatus, STATUS_LABEL, type Severity } from '../../../shared/findings';
import { useT } from '../lib/i18n';

/** The Hindi word of each status. The English words are STATUS_LABEL in shared/findings.ts. */
export const STATUS_HI: Record<FindingStatus, string> = {
  as_designed: 'कोई अंतर नहीं दिखा',
  missing: 'नहीं बना',
  shifted: 'जगह से हटा हुआ',
  different: 'ड्रॉइंग से अलग',
  cannot_judge: 'इस फ़ोटो से तय नहीं',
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
