import type { ReactNode } from 'react';
import { Link } from '../../lib/router';

/** The line over a list: what the list is, and how many. */
export function ListHead(props: { left: ReactNode; right?: ReactNode }) {
  return (
    <div className="list-head">
      <span>{props.left}</span>
      <span>{props.right}</span>
    </div>
  );
}

/**
 * One row of a list: plate, what, where, outcome, confidence and a small key plan (drawn by the screen, passed as
 * `plan`). A link with `to`, a button with only `onClick`. The parent supplies the `<ol>`.
 */
export function ListRow(props: {
  to?: string;
  onClick?: () => void;
  plate: ReactNode;
  what: ReactNode;
  where?: ReactNode;
  outcome: ReactNode;
  conf?: ReactNode;
  plan?: ReactNode;
  current?: boolean;
  dataN?: number;
}) {
  const { to, onClick, plate, what, where, outcome, conf, plan, current, dataN } = props;
  const inner = (
    <>
      {plate}
      <span className="row-main">
        <span className="row-what">{what}</span>
        <span className="row-where">{where}</span>
        <span className="row-out">
          <b>{outcome}</b>
          {conf ? <span className="row-conf">{conf}</span> : null}
        </span>
      </span>
      <span className="row-plan">{plan}</span>
    </>
  );
  const aria = current ? 'true' : undefined;
  return (
    <li>
      {to !== undefined ? (
        <Link className="row" to={to} aria-current={aria} data-n={dataN} onClick={onClick ? () => onClick() : undefined}>
          {inner}
        </Link>
      ) : (
        <button type="button" className="row" aria-current={aria} data-n={dataN} onClick={onClick ? () => onClick() : undefined}>
          {inner}
        </button>
      )}
    </li>
  );
}
