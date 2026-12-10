import { cx } from './cx';

/** A serial as one ruled strip: a cell a character, read letter by letter as one image.
 *  `diff` marks the characters that differ (red box over the neighbours' rules), `hidden` the places
 *  the reader could not see (a hatched cell with no letter). Pass the text as read. */
export function Chars(props: { text: string; diff?: readonly number[]; hidden?: readonly number[]; className?: string }) {
  const { text, diff, hidden, className } = props;
  const chars = [...text];
  return (
    <span className={cx('chars', className)} role="img" aria-label={chars.join(' ')}>
      {chars.map((ch, i) => {
        const isHidden = hidden?.includes(i) === true;
        return (
          <i key={i} className={diff?.includes(i) ? 'is-diff' : isHidden ? 'is-hid' : undefined}>
            {isHidden ? '' : ch}
          </i>
        );
      })}
    </span>
  );
}

/** The comparator row under a serial: a tick under each cell, a red cross where the two serials differ,
 *  a broken tick where a character is hidden. Hidden from a screen reader: the screen says the result. */
export function Compare(props: { n: number; diff?: readonly number[]; hidden?: readonly number[]; className?: string }) {
  const { n, diff, hidden, className } = props;
  return (
    <span className={cx('cmp', className)} aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <i key={i} className={diff?.includes(i) ? 'is-diff' : hidden?.includes(i) ? 'is-hid' : undefined} />
      ))}
    </span>
  );
}
