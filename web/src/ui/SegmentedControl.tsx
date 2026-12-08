import type { ReactNode } from 'react';

export interface SegmentOption<V extends string> {
  value: V;
  /** What the cell shows. */
  label: ReactNode;
  /** Set when the cell's own text is in another language than the page (the hi cell of the language toggle). */
  lang?: string;
  /** Extra line under the label, for the spot selector (14 px, may wrap to two lines). */
  note?: ReactNode;
}

/**
 * A row of cells that share one 2 px ink edge. The selected cell is ink with white text and a filled triangle at its
 * bottom edge, so the selection survives greyscale and sun glare. Every cell is a real button with `aria-pressed`
 * (docs/DESIGN.md 4.2). Cells use min-height and min-width, so a long word or a Hindi line can wrap to two lines.
 */
export function SegmentedControl<V extends string>({
  label,
  options,
  value,
  onChange,
  className,
  size = 'normal',
}: {
  /** Accessible name of the whole group. */
  label: string;
  options: readonly SegmentOption<V>[];
  value: V;
  onChange: (value: V) => void;
  className?: string;
  /** `toggle` is the 56 x 48 two-cell language switch; `normal` fills the width, cells share it equally. */
  size?: 'normal' | 'toggle';
}) {
  return (
    <div className={['seg', size === 'toggle' ? 'seg-toggle' : '', className].filter(Boolean).join(' ')} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} lang={o.lang} onClick={() => onChange(o.value)}>
          <span className="seg-label">{o.label}</span>
          {o.note ? <span className="seg-note">{o.note}</span> : null}
        </button>
      ))}
    </div>
  );
}
