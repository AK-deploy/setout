import type { CSSProperties, ReactNode } from 'react';
import { cx } from './cx';

/** A decision set down ('Confirmed' / 'पुष्टि हुई'): a status element, so a screen reader hears it.
 *  It arrives by the `set` motion once and rests. Where it stands, and where focus goes, is the screen's. */
export function Stamp(props: { delay?: number; className?: string; children: ReactNode }) {
  const { delay, className, children } = props;
  return (
    <p className={cx('stamp', 'a-set', className)} role="status" style={{ '--d': `${delay ?? 0}ms` } as CSSProperties}>
      {children}
    </p>
  );
}
