import type { CSSProperties, KeyboardEvent } from 'react';
import { cx } from './cx';

/**
 * A figure on a dimension string: a box breaking the string. `name` says what it measures;
 * `unsure` is the reader's doubt (red-pen box), `wrong` a figure that cannot be right;
 * `readOnly` letters the figure with no box.
 */
export function FigureField(props: {
  name: string;
  value: string;
  onChange: (value: string) => void;
  state?: 'unsure' | 'wrong';
  describedBy?: string;
  readOnly?: boolean;
  id?: string;
  className?: string;
  style?: CSSProperties;
  onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void;
}) {
  const { name, value, onChange, state, describedBy, readOnly, id, className, style, onKeyDown } = props;
  return (
    <input
      className={cx('figf', state === 'unsure' && 'is-unsure', state === 'wrong' && 'is-wrong', className)}
      id={id}
      style={style}
      inputMode="numeric"
      autoComplete="off"
      value={value}
      aria-label={name}
      aria-invalid={state === 'wrong' ? true : undefined}
      aria-describedby={describedBy}
      readOnly={readOnly}
      tabIndex={readOnly ? -1 : undefined}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={onKeyDown}
    />
  );
}
