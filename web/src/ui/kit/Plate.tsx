import { cx } from './cx';

/**
 * The number plate: the red plate for a number that needs a person; `cannot` is white with a dashed ink edge ("Cannot
 * judge"); `plain` is an ink numeral with no fill, for a number that needs no one.
 */
export function Plate(props: { n: number | string; cannot?: boolean; plain?: boolean }) {
  const { n, cannot, plain } = props;
  return <span className={cx('plate', cannot && 'plate--cannot', plain && 'plate--plain')}>{n}</span>;
}
