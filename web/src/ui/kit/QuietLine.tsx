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

/**
 * The quiet line of a picture with its control on the same row: the items in quiet type at the left, then the control
 * (a TextControl) at the right.
 */
export function QuietRow(props: { items: readonly ReactNode[]; control?: ReactNode; className?: string }) {
  const { items, control, className } = props;
  return (
    <div className={cx('quiet-line', className)}>
      <p className="quiet">
        {items.map((item, i) => (
          <span key={i}>{item}</span>
        ))}
      </p>
      {control}
    </div>
  );
}
