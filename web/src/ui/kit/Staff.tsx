import { cx } from './cx';
import { radioKeys } from './radio';

export interface StaffCell<V extends string | number> {
  value: V;
  /** The floor's mark ('2', 'G'), or a word with `word` ('All'). */
  mark: string;
  /** The level figure in the one format ('+6.450'). */
  level?: string;
  /** The screen reader's name ('Second floor, level +6.450'). */
  name: string;
  word?: boolean;
}

/** The floor switch: a levelling staff with graduations and true levels. The cells are given top to bottom as they stand on the staff. A radio group with one tab stop; the arrow keys move and choose. `edge` is the staff standing at a picture's left edge; `inert` holds it while a check runs. */
export function Staff<V extends string | number>(props: { label: string; cells: readonly StaffCell<V>[]; value: V; onChange: (value: V) => void; edge?: boolean; inert?: boolean; className?: string }) {
  const { label, cells, value, onChange, edge, inert, className } = props;
  const chosen = cells.some((c) => c.value === value);
  return (
    <div
      className={cx('staff', edge && 'lvl', className)}
      role="radiogroup"
      aria-label={label}
      inert={inert || undefined}
      onKeyDown={radioKeys(cells.map((c) => c.value), value, onChange)}
    >
      {cells.map((c, i) => (
        <button
          key={String(c.value)}
          type="button"
          role="radio"
          aria-checked={c.value === value}
          tabIndex={c.value === value || (!chosen && i === 0) ? 0 : -1}
          data-v={String(c.value)}
          aria-label={c.name}
          onClick={() => onChange(c.value)}
        >
          <span className={cx('fl', c.word && 'al')}>{c.mark}</span>
          {c.level ? <span className="lv">{c.level}</span> : null}
        </button>
      ))}
    </div>
  );
}
