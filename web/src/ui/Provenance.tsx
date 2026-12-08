import type { ReactNode } from 'react';
import { useT } from '../lib/i18n';

/**
 * A provenance line (docs/DESIGN.md 4.11): 14 px, ink-3, an 8 px square marker, sentence case, and the data token
 * alone in mono. It is built only from fields the response carries; with no field there is no line.
 *
 *   <Provenance label={t('look at', 'यहाँ देखें')} value={f.where} />   look at: <mono>value</mono>
 *   <Provenance>{t('model-reported, not a measurement', '…')}</Provenance>   a plain sentence, no data token
 */
export function Provenance({ label, value, children }: { label?: ReactNode; value?: string | number | null; children?: ReactNode }) {
  const hasValue = value !== undefined && value !== null && value !== '';
  if (!hasValue && !children) return null;
  return (
    <p className="prov">
      <span className="prov-mark" aria-hidden="true" />
      <span className="prov-text">
        {label ? <>{label}: </> : null}
        {hasValue ? <span className="mono">{value}</span> : null}
        {hasValue && children ? ' ' : null}
        {children}
      </span>
    </p>
  );
}

/**
 * A picture or canvas with its caption: `FIG. n` and one sentence that says what it is, including whether it is
 * simulated. A perspective view adds the not-to-scale line. A view that is not to scale never carries a scale.
 */
export function Figure({ n, caption, notToScale = false, children, className }: { n: number; caption: ReactNode; notToScale?: boolean; children: ReactNode; className?: string }) {
  const { t } = useT();
  return (
    <figure className={`figure${className ? ` ${className}` : ''}`}>
      {children}
      <figcaption>
        <span className="figure-n">
          {t('FIG.', 'चित्र')} {n}
        </span>{' '}
        {caption}
        {notToScale && <span className="figure-scale"> {t('Perspective view, not to scale. Read sizes from the numbers.', 'परिप्रेक्ष्य दृश्य है, पैमाने के अनुसार नहीं। माप संख्याओं से पढ़ें।')}</span>}
      </figcaption>
    </figure>
  );
}
