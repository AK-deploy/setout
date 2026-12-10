import type { CSSProperties } from 'react';
import { cx } from './cx';

export type VialState = 'centre' | 'off' | 'none';

const BUBBLE_START = { '--bx': '-23px' } as CSSProperties;

/**
 * The level without its bubble: the square-cornered body, the vial window with true round ends,
 * the two hairlines. `broken` draws the body in broken line (the product cannot tell). The other
 * answer marks of S7 stand on the same level.
 */
export function LevelBody(props: { broken?: boolean }) {
  return (
    <>
      <rect className="vbody" x="1.5" y="1.5" width="93" height="29" strokeDasharray={props.broken ? '7 5' : undefined} />
      <rect className="t vwin" x="16" y="8" width="64" height="16" rx="8" />
      <path className="t" d="M38 8v16M58 8v16" />
    </>
  );
}

/**
 * A spirit level that reads centre, off or nothing. It writes no colour (the classes take them)
 * and stands still: its motion (M11) belongs to the unit answer. `boxed` is the level in the
 * 96 by 48 box in which every answer mark of S7 stands. `name` is what the level reads, in the
 * page's language; the screen passes it.
 */
export function Vial(props: { state: VialState; name: string; boxed?: boolean; className?: string }) {
  const { state, name, boxed, className } = props;
  const viewBox = boxed ? '0 -8 96 48' : state === 'off' ? '0 0 96 44' : '0 0 96 32';
  return (
    <svg className={cx('vial', `vial--${state}`, className)} viewBox={viewBox} role="img" aria-label={name}>
      <LevelBody broken={state === 'none'} />
      {state === 'centre' && <ellipse className="s vb" style={BUBBLE_START} cx="48" cy="16" rx="8" ry="4.5" />}
      {state === 'off' && (
        <>
          <ellipse className="s vb" style={BUBBLE_START} cx="71" cy="16" rx="8" ry="4.5" />
          <g className="varr">
            <path className="r" d="M64 38h20" />
            <path className="rs" d="M57 38l9-4.500v9z" />
          </g>
        </>
      )}
      {state === 'none' && <path className="r vx" d="M42 10l12 12M54 10L42 22" />}
    </svg>
  );
}
