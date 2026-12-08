import { type ReactNode, useId } from 'react';

/**
 * Surfaces without cards (docs/DESIGN.md 4.3). A section is a 2 px ink top rule, an h2 and its content, with the
 * section's action at the right of the heading row (48 px). Rows inside are separated by 1 px rules, and a panel is a
 * 2 px ink border with square corners. Nested boxes exist only for an honesty label and the handoff block.
 */
export function Section({ title, action, children, className }: { title: ReactNode; action?: ReactNode; children?: ReactNode; className?: string }) {
  const id = useId();
  return (
    <section className={`section${className ? ` ${className}` : ''}`} aria-labelledby={id}>
      <div className="section-head">
        <h2 id={id}>{title}</h2>
        {action ? <div className="section-action">{action}</div> : null}
      </div>
      {children}
    </section>
  );
}

/** A ruled box for facts and tables: 2 px ink edge, radius 0. */
export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={`box${className ? ` ${className}` : ''}`}>{children}</div>;
}

/**
 * A ruled disclosure row on the native element: a 56 px summary and a 24 px square plus or minus glyph.
 * Honesty text is open by default; long technical detail passes `defaultOpen={false}`.
 */
export function Disclosure({ title, children, defaultOpen = true, className }: { title: ReactNode; children: ReactNode; defaultOpen?: boolean; className?: string }) {
  return (
    <details className={`disclosure${className ? ` ${className}` : ''}`} open={defaultOpen}>
      <summary>
        <span className="disclosure-title">{title}</span>
        <svg className="disclosure-glyph" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" focusable="false">
          <rect x="1" y="1" width="22" height="22" />
          <path d="M6 12h12" />
          <path className="plus" d="M12 6v12" />
        </svg>
      </summary>
      <div className="disclosure-body">{children}</div>
    </details>
  );
}
