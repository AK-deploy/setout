import type { ReactNode } from 'react';
import { useT } from '../../lib/i18n';
import { Link } from '../../lib/router';
import { cx } from './cx';
import { Pictogram } from './Pictogram';

/**
 * The foot of a sheet: the drawing's title block (SPEC section 2, "The sheet and its title block").
 *
 * Line 1 (`title`) is this sheet; line 2 (`sub`) is its job, the project or the place; the mark cell is this
 * sheet's number. A string or a number as `mark` is lettered (`markName` is what a screen reader hears for it);
 * any other node, a `Plate` for instance, is drawn as it is. `scale` ends the mark cell.
 *
 * The way back is the first cell: a string is a route (default "/"), a function is a button, `null` draws the
 * product's mark and no way back (the start sheet).
 *
 * The children are the cells that act, `Key`s. With two, the main one is `kind="ink"` and LAST, so it stands on
 * the right. `lead="wide"` is the 2 to 3 split of the design (`.tb-act.lead-wide`). A screen with no action passes
 * no children: the title row alone carries the safe-area inset as paper. `info={false}` draws the action row
 * alone (the start page's second band). The block's height is the token `--foot`; nothing measures it.
 */
export function TitleBlock(props: {
  back?: string | (() => void) | null;
  title?: ReactNode;
  sub?: ReactNode;
  mark?: ReactNode;
  markName?: string;
  scale?: ReactNode;
  info?: boolean;
  lead?: 'wide';
  className?: string;
  children?: ReactNode;
}) {
  const { back = '/', title, sub, mark, markName, scale, info, lead, className, children } = props;
  const { t } = useT();
  const backName = t('Back', 'पीछे');
  const hasMark = mark !== undefined && mark !== null && mark !== false;
  const lettered = typeof mark === 'string' || typeof mark === 'number';

  let first: ReactNode;
  if (back === null) {
    first = (
      <span className="tb-back" aria-hidden="true">
        <Pictogram name="mark" />
      </span>
    );
  } else if (typeof back === 'function') {
    first = (
      <button type="button" className="tb-back" aria-label={backName} onClick={() => back()}>
        <Pictogram name="back" />
      </button>
    );
  } else {
    first = (
      <Link to={back} className="tb-back" aria-label={backName}>
        <Pictogram name="back" />
      </Link>
    );
  }

  return (
    <footer className={cx('tb', className)}>
      {info !== false ? (
        <div className="tb-info">
          {first}
          <div className="tb-title">
            {title ? <p className="t1">{title}</p> : null}
            {sub ? <p className="t2">{sub}</p> : null}
          </div>
          {hasMark ? (
            <div className="tb-mark">
              {lettered ? (
                <span className="m" role={markName ? 'img' : undefined} aria-label={markName}>
                  {mark}
                </span>
              ) : (
                mark
              )}
              {scale ? <span className="sc">{scale}</span> : null}
            </div>
          ) : null}
        </div>
      ) : null}
      {children ? <div className={cx('tb-act', lead === 'wide' && 'lead-wide')}>{children}</div> : null}
    </footer>
  );
}
