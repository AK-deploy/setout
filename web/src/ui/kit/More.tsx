import { Fragment, type ReactNode } from 'react';
import { cx } from './cx';

/** Details, closed unless `open`: the record, the passes by kind. `rows` are term and description pairs. */
export function More(props: { summary: ReactNode; rows?: readonly (readonly [ReactNode, ReactNode])[]; open?: boolean; className?: string; children?: ReactNode }) {
  const { summary, rows, open, className, children } = props;
  return (
    <details className={cx('more', className)} open={open}>
      <summary>{summary}</summary>
      {rows ? (
        <dl>
          {rows.map(([term, description], i) => (
            <Fragment key={i}>
              <dt>{term}</dt>
              <dd>{description}</dd>
            </Fragment>
          ))}
        </dl>
      ) : null}
      {children}
    </details>
  );
}
