import type { ReactNode } from 'react';
import { cx } from './cx';

/**
 * A mark lettered in a box: a pad (P-1), a unit (CH-01), a delivery (D-013), a sheet (F3), a view (P1). Figures and marks
 * only, Latin digits in both languages. `name` is given when the tag stands alone and must be read out.
 */
export function Tag(props: { name?: string; className?: string; children: ReactNode }) {
  const { name, className, children } = props;
  return (
    <span className={cx('tag', className)} role={name ? 'img' : undefined} aria-label={name}>
      {children}
    </span>
  );
}
