import { cx } from './cx';

/** What a plate stands for: nb = Not built (solid red), cj = Cannot judge (broken red edge), ok = Seen built (ink edge). */
export type PlateKind = 'nb' | 'cj' | 'ok';

/**
 * The number plate: the number that ties a picture, a list and a strip. A plate of the new language always names its
 * `kind`: nb = Not built (solid red), cj = Cannot judge (broken red edge), ok = Seen built (ink edge). `size="l"` is the
 * open plate of a strip or a title block (48 px). `name` is given when the plate stands alone and must be read out
 * ("19, Column B3, second floor, not built" is the link's name on a strip, so a plate inside a named link needs none).
 * A word never goes in a plate: a number or a mark.
 *
 * With no `kind` the plate is the old kit's and renders as before (the two flags `cannot` and `plain` are the old kit's
 * and go with it).
 */
export function Plate(props: {
  n: number | string;
  kind?: PlateKind;
  size?: 'l';
  name?: string;
  className?: string;
  cannot?: boolean;
  plain?: boolean;
}) {
  const { n, kind, size, name, className, cannot, plain } = props;
  if (kind) {
    return (
      <span
        className={cx('plate', `plate--${kind}`, size === 'l' && 'plate--l', className)}
        role={name ? 'img' : undefined}
        aria-label={name}
      >
        {n}
      </span>
    );
  }
  return <span className={cx('plate', cannot && 'plate--cannot', plain && 'plate--plain')}>{n}</span>;
}
