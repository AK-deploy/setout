import type { ReactNode } from 'react';
import { cx } from './cx';
import { radioKeys } from './radio';

export interface CutOption<V extends string> {
  value: V;
  label: ReactNode;
  /** The screen reader's name for the cell, when the label alone does not say it. */
  name?: string;
  /** Set on a cell written in another language (the language row of Settings). */
  lang?: string;
}

/** A switch cut from one strip of cells; the chosen cell is inked. A radio group with one tab stop; the arrow keys move and choose. `fig` letters the cells (grades: M20, M25). */
export function Cut<V extends string>(props: { label: string; options: readonly CutOption<V>[]; value: V; onChange: (value: V) => void; fig?: boolean; className?: string }) {
  const { label, options, value, onChange, fig, className } = props;
  const chosen = options.some((o) => o.value === value);
  return (
    <div
      className={cx('cut', fig && 'cut--fig', className)}
      role="radiogroup"
      aria-label={label}
      onKeyDown={radioKeys(options.map((o) => o.value), value, onChange)}
    >
      {options.map((o, i) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          tabIndex={o.value === value || (!chosen && i === 0) ? 0 : -1}
          data-v={o.value}
          lang={o.lang}
          aria-label={o.name}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
