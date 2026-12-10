import { createContext, useContext, useState, type CSSProperties, type ReactNode } from 'react';
import { cx } from './cx';
import { Pictogram } from './Pictogram';

export type RowsKind = 'ul' | 'ol' | 'dl';

const RowsAs = createContext<RowsKind>('ul');

/**
 * Ruled rows: a schedule or a list (SPEC 2, Parts). Rules, never boxes. `label` names a list for a screen
 * reader and goes only on a `ul` or an `ol`; a `dl` has no role that takes a name (SPEC 6.10).
 */
export function Rows(props: { as?: RowsKind; label?: string; className?: string; children: ReactNode }) {
  const { as = 'ul', label, className, children } = props;
  const Tag = as;
  return (
    <RowsAs.Provider value={as}>
      <Tag className={cx('rows', className)} aria-label={as === 'dl' ? undefined : label}>
        {children}
      </Tag>
    </RowsAs.Provider>
  );
}

/**
 * One ruled row. `label` is a word or a `Pictogram` (then `labelName` is the word a screen reader gets),
 * `value` is lettered (figures, tags), `end` is the mark at the row's end (a tick, a cross, a plus).
 * `style` carries a motion delay (`--d`) and `className` its motion class.
 */
export function Row(props: {
  label?: ReactNode;
  labelName?: string;
  value?: ReactNode;
  end?: ReactNode;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}) {
  const as = useContext(RowsAs);
  const { label, labelName, value, end, className, style, children } = props;
  const name = labelName ? <span className="sr">{labelName}</span> : null;
  const mark = end ? <span className="end">{end}</span> : null;
  if (as === 'dl') {
    return (
      <div className={className} style={style}>
        <dt className="lab">
          {label}
          {name}
        </dt>
        <dd className="val">
          {value}
          {children}
          {mark}
        </dd>
      </div>
    );
  }
  return (
    <li className={className} style={style}>
      {label !== undefined ? (
        <span className="lab">
          {label}
          {name}
        </span>
      ) : null}
      {value !== undefined ? <span className="val">{value}</span> : null}
      {children}
      {mark}
    </li>
  );
}

/** A ruled row with a plus: closed, its body is not in the page. Used inside `Rows as="ul"` or `"ol"`. */
export function FoldRow(props: { summary: ReactNode; open?: boolean; className?: string; children: ReactNode }) {
  const [open, setOpen] = useState(props.open ?? false);
  return (
    <li className={cx('fold', props.className)}>
      <button type="button" className="fold-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        {props.summary}
        <Pictogram name={open ? 'minus' : 'plus'} className="end" />
      </button>
      {open ? <div className="fold-body">{props.children}</div> : null}
    </li>
  );
}
