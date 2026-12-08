import type { ReactNode } from 'react';
import { cx } from './cx';

/** A fact that holds for the whole screen: no model, simulated site, no connection. In the flow, never dismissed. */
export function Notice(props: { children: ReactNode; alert?: boolean; className?: string }) {
  const { children, alert, className } = props;
  return (
    <p className={cx('notice', className)} role={alert ? 'alert' : undefined}>
      {children}
    </p>
  );
}
