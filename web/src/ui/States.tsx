import type { ReactNode } from 'react';
import { useT } from '../lib/i18n';

/**
 * Loading, empty and error states drawn as blank sheets (docs/DESIGN.md 3.6, K31). Nothing spins, shimmers or fades:
 * the sheet is ruled and still, and what is not finished yet is drawn with the hatch, the same mark the meter and the
 * check steps use for "not finished". An empty state says how to fill it. An error is an outlined notice in the flow
 * that stays until it is dealt with, says what failed and gives one next action. None of them is a toast.
 */

/**
 * A loading sheet: the word `Loading` (or the sentence you pass) on the first ruled row, then static ruled rows each
 * holding a hatched bar. `aria-busy` with a polite status role, so a screen reader hears it once. `compact` drops the
 * outer rules, for inside a picture frame.
 */
export function LoadingSheet({ children, rows = 3, compact = false, className }: { children?: ReactNode; rows?: number; compact?: boolean; className?: string }) {
  const { t } = useT();
  return (
    <div className={`blank-sheet loading${compact ? ' compact' : ''}${className ? ` ${className}` : ''}`} role="status" aria-busy="true">
      <p className="blank-word">{children ?? t('Loading', 'लोड हो रहा है')}</p>
      <div className="blank-rows" aria-hidden="true">
        {Array.from({ length: rows }, (_, i) => (
          <span key={i} className="blank-row" />
        ))}
      </div>
    </div>
  );
}

/**
 * An empty state: a ruled block with the sentence that says what is empty, a line on how to fill it, one 56 px primary
 * action when there is one, and an optional 14 px line under it. The action is passed in, so it is a Link or a button
 * of the screen's own.
 */
export function EmptyState({ title, how, action, note }: { title: ReactNode; how: ReactNode; action?: ReactNode; note?: ReactNode }) {
  return (
    <div className="blank-sheet empty">
      <p className="blank-title">{title}</p>
      <p className="blank-how">{how}</p>
      {action ? <div className="blank-action">{action}</div> : null}
      {note ? <p className="blank-note">{note}</p> : null}
    </div>
  );
}

/**
 * An error: a full-width box with a 2 px outline, a square glyph, what failed, and the one thing to do next. It is a
 * persistent block in the flow (role alert) and not a toast. The retry is a 56 px button when there is something to
 * retry. The words `Problem` and `What to do` lead their lines, so the box is not colour alone.
 */
export function ErrorSheet({ what, fix, onRetry, retryLabel }: { what: ReactNode; fix: ReactNode; onRetry?: () => void; retryLabel?: string }) {
  const { t } = useT();
  return (
    <div className="blank-sheet error" role="alert">
      <svg className="glyph" viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="miter" aria-hidden="true" focusable="false">
        <rect x="2" y="2" width="16" height="16" />
        <path d="M10 6v5M10 13.7v.1" strokeLinecap="round" />
      </svg>
      <div className="blank-error-body">
        <p>
          <strong>{t('Problem', 'समस्या')}:</strong> {what}
        </p>
        <p>
          <strong>{t('What to do', 'क्या करें')}:</strong> {fix}
        </p>
        {onRetry ? (
          <button type="button" className="btn big" onClick={onRetry}>
            {retryLabel ?? t('Try again', 'फिर कोशिश करें')}
          </button>
        ) : null}
      </div>
    </div>
  );
}
