import type { ReactNode } from 'react';
import { cx } from './cx';

/** A label over the screen's own `<input>`, `<select>` or `<textarea>`. */
export function Field(props: { label: ReactNode; className?: string; children: ReactNode }) {
  const { label, className, children } = props;
  return (
    <label className={cx('field', className)}>
      <span>{label}</span>
      {children}
    </label>
  );
}
