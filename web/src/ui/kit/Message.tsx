import type { ReactNode } from 'react';
import { cx } from './cx';

/**
 * A drafted text. To be read, it has no frame. A draft the person edits is passed as a `<textarea>` with `field`
 * and gets a field's edge.
 */
export function Message(props: { to?: ReactNode; lang?: string; field?: boolean; children: ReactNode }) {
  const { to, lang, field, children } = props;
  return (
    <div className={cx('msg', field && 'msg--field')}>
      {to ? <p className="msg-to">{to}</p> : null}
      {field ? children : (
        <p className="msg-text" lang={lang}>
          {children}
        </p>
      )}
    </div>
  );
}
