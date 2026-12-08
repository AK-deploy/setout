import { confidenceBand, confidenceText } from '../../../shared/findings';
import { useT } from '../lib/i18n';

/**
 * The confidence meter (docs/DESIGN.md 4.6). The band word, an 8 px bar with a tick at 0.5, and the value.
 * It draws the number the model gave: no range, no percentage, no invented margin. Below 0.5 the fill is hatched
 * and the sentence "take a closer look" stays in full. The wording is confidenceText() from shared/findings.ts,
 * unchanged; a screen reader gets that exact string, the pieces drawn on screen are hidden from it.
 */
export function ConfidenceMeter({ value }: { value: number }) {
  const { t } = useT();
  const band = confidenceBand(value);
  const full = confidenceText(value);
  const [head = full, closer] = full.split(' — ');
  const [word = head] = head.split(' · ');
  const share = Math.min(1, Math.max(0, value));
  return (
    <span className={`meter band-${band}`}>
      <span className="sr-only">
        {t('Confidence', 'भरोसा')}: {full}
      </span>
      <span className="meter-row" aria-hidden="true">
        <span className="meter-word">{word}</span>
        <span className="meter-bar">
          <span className={`meter-fill${share < 0.5 ? ' unsure' : ''}`} style={{ width: `${share * 100}%` }} />
          <span className="meter-tick" />
        </span>
        <span className="meter-value">{value.toFixed(2)}</span>
      </span>
      {closer && (
        <span className="meter-closer" aria-hidden="true">
          {closer}
        </span>
      )}
    </span>
  );
}
