import { cx } from './cx';

/**
 * A drawn scale bar. With `ratio` it is the bar with the ratio lettered beside it (S6, QR
 * sheets); without, the bar alone. It writes no colour.
 */
export function ScaleBar(props: { width?: number; ratio?: string; name?: string; className?: string }) {
  const w = props.width ?? 96;
  const bar = (
    <svg className="scalebar" viewBox={`0 0 ${w} 12`} width={w} height="12" aria-hidden="true" focusable="false">
      <rect className="o" x="0.75" y="2.75" width={w - 1.5} height="6.5" />
      <path className="f" d={`M0 2h${w / 4}v8H0zM${w / 2} 2h${w / 4}v8H${w / 2}z`} />
    </svg>
  );
  if (props.ratio === undefined) return bar;
  return (
    <span className={cx('mk-scale', props.className)} role={props.name ? 'img' : undefined} aria-label={props.name}>
      {bar}
      <span className="fig">{props.ratio}</span>
    </span>
  );
}
