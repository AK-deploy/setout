import type { ReactNode } from 'react';
import { cx } from './cx';

/** Model, time and cost in quiet type. The items are separated by the flex gap, never by a dot. */
export function QuietLine(props: { items: readonly ReactNode[]; className?: string }) {
  const { items, className } = props;
  return (
    <p className={cx('quiet', className)}>
      {items.map((item, i) => (
        <span key={i}>{item}</span>
      ))}
    </p>
  );
}
