import type { ReactNode } from 'react';
import { cx } from './cx';

/**
 * A ruled strip of equal cells (SPEC 2, Parts): a title block's row of names. The children are the cells
 * (links, list items or spans). `label` names a `nav` or a `ul` only.
 */
export function Cells(props: { as?: 'div' | 'nav' | 'ul'; label?: string; className?: string; children: ReactNode }) {
  const { as = 'div', label, className, children } = props;
  const Tag = as;
  return (
    <Tag className={cx('cells', className)} aria-label={as === 'div' ? undefined : label}>
      {children}
    </Tag>
  );
}
