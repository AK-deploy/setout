import { Fragment, type ReactNode } from 'react';
import { sentences } from '../../../../shared/words';
import { cx } from './cx';

/**
 * The answer, first on the screen: one line that says what the check found, and under it the rest (what is not
 * claimed). A string `rest` is split into sentences, each in its own span, so a line break falls between sentences.
 */
export function Answer(props: { children: ReactNode; rest?: ReactNode; className?: string }) {
  const { children, rest, className } = props;
  return (
    <div className={cx('gut', className)}>
      <h1 className="answer">{children}</h1>
      {rest ? (
        <p className="rest">
          {typeof rest === 'string'
            ? sentences(rest).map((s, i) => (
                <Fragment key={i}>
                  {i > 0 ? ' ' : null}
                  <span>{s}</span>
                </Fragment>
              ))
            : rest}
        </p>
      ) : null}
    </div>
  );
}
