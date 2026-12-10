import type { ReactNode } from 'react';
import './schedule.css';

/** How many empty ruled rows follow the real ones: enough to reach the foot of a tall phone; the sheet's edge clips the rest. */
export const GHOST_ROWS = 14;

/**
 * A list as a schedule ruled by rows to the foot of the sheet. The paper table starts at the top of the sheet
 * and is ruled down to its foot; rows not yet used stay ruled and empty (hidden from a screen reader, clipped
 * by the sheet's edge). Rules run between rows only: there is no vertical rule.
 */
export function RuledSchedule(props: {
  /** the table's own class: 'rev', 'rec' */
  className: string;
  /** the table's name for a screen reader */
  label: string;
  /** how many columns the table has */
  cols: number;
  /** `<col>` elements, when the table has a fixed column grid */
  colgroup?: ReactNode;
  /** the `<th scope="col">` cells of the one head row */
  head: ReactNode;
  /** the real rows, each a `<tr>` */
  children?: ReactNode;
}) {
  const { className, label, cols, colgroup, head, children } = props;
  return (
    <div className="paper">
      <table className={className} aria-label={label}>
        {colgroup ? <colgroup>{colgroup}</colgroup> : null}
        <thead>
          <tr>{head}</tr>
        </thead>
        <tbody>
          {children}
          {Array.from({ length: GHOST_ROWS }, (_, i) => (
            <tr key={`gz${i}`} className="gz" aria-hidden="true">
              {Array.from({ length: cols }, (_, c) => (
                <td key={c} />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
