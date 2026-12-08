import type { ReactNode } from 'react';
import { type Finding, type FindingStatus, type Severity, reviewOrder } from '../../../shared/findings';
import { useT } from '../lib/i18n';
import { SEVERITY_TEXT, useStatusText } from './status-words';

/**
 * The Status stamp and the severity box (docs/DESIGN.md 4.4).
 *
 * A status is a word, a glyph and a colour, in that order of importance. The kind is a closed set of six, and every
 * kind must have a glyph: GLYPH is a Record over FindingStatus, so a seventh kind does not type-check until it has
 * one. The word comes from STATUS_LABEL and STATUS_HI through the same kind, so a status cannot be drawn without it.
 */
export type StatusKind = FindingStatus;

/** 20 px stroked glyphs, one silhouette per meaning. They carry no colour of their own: they draw in currentColor. */
const GLYPH: Record<StatusKind, ReactNode> = {
  // Tick in a filled circle. The tick is knocked out in the tint under the stamp.
  as_designed: (
    <>
      <circle cx="10" cy="10" r="9" fill="currentColor" stroke="none" />
      <path className="knock" d="M5.6 10.4l3.1 3.1 5.8-6.6" />
    </>
  ),
  // X in a square
  missing: (
    <>
      <rect x="2" y="2" width="16" height="16" />
      <path d="M6.2 6.2l7.6 7.6M13.8 6.2l-7.6 7.6" />
    </>
  ),
  // Double-headed horizontal arrow standing on a bar
  shifted: (
    <>
      <path d="M2 17h16" />
      <path d="M2.5 9h15M6 5.5L2.5 9 6 12.5M14 5.5l3.5 3.5-3.5 3.5" />
    </>
  ),
  // Diamond with a bar
  different: (
    <>
      <path d="M10 1.5L18.5 10 10 18.5 1.5 10z" />
      <path d="M6 10h8" />
    </>
  ),
  // Dashed circle with a question mark
  cannot_judge: (
    <>
      <circle cx="10" cy="10" r="8.5" strokeDasharray="3.2 2.6" />
      <path d="M7.7 8a2.4 2.4 0 1 1 3.4 2.2c-.7.4-1.1.9-1.1 1.7" />
      <path d="M10 14.6v.1" strokeLinecap="round" />
    </>
  ),
  // Empty dashed square
  not_assessed: <rect x="2" y="2" width="16" height="16" strokeDasharray="3.2 2.6" />,
};

export function StatusGlyph({ kind, size = 20 }: { kind: StatusKind; size?: number }) {
  return (
    <svg className="glyph" viewBox="0 0 20 20" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="miter" aria-hidden="true" focusable="false">
      {GLYPH[kind]}
    </svg>
  );
}

/**
 * A status mark. It is a label, not a control: no hover, no pressed state, no focus, square corners, 32 px high.
 * `quiet` is for a match inside a list of results: the tick and the word, no box and no tint, still drawn so that an
 * unmarked row never reads as "not checked".
 */
export function Status({ kind, size = 'md', quiet = false }: { kind: StatusKind; size?: 'md' | 'lg'; quiet?: boolean }) {
  const text = useStatusText();
  return (
    <span className={`status status-${kind} status-${size}${quiet ? ' quiet' : ''}`}>
      <StatusGlyph kind={kind} size={size === 'lg' ? 24 : 20} />
      <span className="status-word">{text(kind)}</span>
    </span>
  );
}

/** The status of the finding that most needs a person, for a group such as a check run in a list. */
export function worstStatus(findings: Finding[]): StatusKind | undefined {
  return reviewOrder(findings)[0]?.status;
}

/** Severity: the existing words in a box, with 3, 2 or 1 filled squares out of 3. It never takes a hue. */
export function SeverityBox({ severity }: { severity: Severity }) {
  const { t } = useT();
  if (severity === 'none') return null;
  const [en, hi] = SEVERITY_TEXT[severity];
  const level = severity === 'high' ? 3 : severity === 'medium' ? 2 : 1;
  return (
    <span className={`severity severity-${severity}`}>
      <span className="severity-word">
        {t(en, hi)} {t('severity', 'गंभीरता')}
      </span>
      <span className="severity-squares" aria-hidden="true">
        {[1, 2, 3].map((i) => (
          <span key={i} className={i <= level ? 'on' : undefined} />
        ))}
      </span>
    </span>
  );
}
