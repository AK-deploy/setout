import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useT } from '../../lib/i18n';
import { sightLine } from './sketch';
import './camera-marks.css';

/** Where the code stands now: not found yet, found, held by the sensors, lost. */
export type CodeState = 'search' | 'found' | 'held' | 'lost';

type Box = [number, number, number, number];
type Corner = readonly [sx: number, sy: number];

/** The four corners in order: top left, top right, bottom right, bottom left. */
const CORNERS: readonly Corner[] = [
  [1, 1],
  [-1, 1],
  [-1, -1],
  [1, -1],
];
/** Half the open square the ticks stand in while searching, in screen pixels. */
const HALF = 67;

const solid = (sx: number, sy: number, a: number): string => `M0 ${sy * a}V0H${sx * a}`;
/** A corner in broken line: a short L and two dashes. */
const broken = (sx: number, sy: number, q: number): string => {
  const a = 10;
  const g = 11;
  const n = 31;
  return `M0 ${sy * (a + q)}V0H${sx * (a + q)}M0 ${sy * (a + g - q)}V${sy * (n + q)}M${sx * (a + g - q)} 0H${sx * (n + q)}`;
};

/** One corner: the ink casing, then the paper line over it, at one screen pixel a unit. */
function Mark({ d, dc = d }: { d: string; dc?: string }) {
  return (
    <>
      <path className="fc" d={dc} />
      <path className="fl" d={d} />
    </>
  );
}

/**
 * The marks over the camera picture, for the svg the page lays over it (an svg that carries the scale `--k`).
 * Searching: four open ticks at the middle of the view. Found: the ticks close on the code and a red dot lands on it.
 * Held: the ticks stay solid and the dot is an open ring. Lost: the ticks go to broken line where the code was last seen.
 */
export function CodeMarks({
  state = 'found',
  centre,
  box,
  at,
  animate = true,
}: {
  state?: CodeState;
  /** the middle of the camera view, in the picture's pixels: where the open ticks stand while searching, and where they set out from when the code is found */
  centre?: [number, number];
  /** the code's box in the picture's pixels (left, top, right, bottom): where it is (found), where it is held (held), where it was last seen (lost) */
  box?: Box;
  /** the code's middle: the red dot (found), the open ring (held) */
  at?: [number, number];
  animate?: boolean;
}) {
  if (state === 'search') {
    if (!centre) return null;
    return (
      <g className="find find--search">
        <g transform={`translate(${centre[0]} ${centre[1]})`}>
          <g className="fix">
            {CORNERS.map(([sx, sy]) => (
              <g key={`${sx}${sy}`} transform={`translate(${-sx * HALF} ${-sy * HALF})`}>
                <Mark d={solid(sx, sy, 23)} />
              </g>
            ))}
          </g>
        </g>
      </g>
    );
  }
  if (!box) return null;
  const [l, t, r, b] = box;
  const spots: readonly [number, number][] = [
    [l, t],
    [r, t],
    [r, b],
    [l, b],
  ];
  const mid: [number, number] = at ?? [(l + r) / 2, (t + b) / 2];
  const dot = state === 'found' || state === 'held';
  const land = state === 'found' && animate;
  return (
    <g className={`find find--${state}`}>
      {CORNERS.map(([sx, sy], i) => {
        const [x, y] = spots[i] as [number, number];
        const at1 = (
          <g transform={`translate(${x} ${y})`}>
            <g className="fix">{state === 'lost' ? <Mark d={broken(sx, sy, 0)} dc={broken(sx, sy, 2)} /> : <Mark d={solid(sx, sy, 17)} />}</g>
          </g>
        );
        if (state === 'found' && animate && centre) {
          const from = { '--fx': `calc(${centre[0] - x}px + ${-sx * HALF}px * var(--k, 1))`, '--fy': `calc(${centre[1] - y}px + ${-sy * HALF}px * var(--k, 1))` } as CSSProperties;
          return (
            <g key={`${sx}${sy}`} className="tkc" style={from}>
              {at1}
            </g>
          );
        }
        return <g key={`${sx}${sy}`}>{at1}</g>;
      })}
      {dot ? (
        <g transform={`translate(${mid[0]} ${mid[1]})`}>
          <g className="fix cam-dot">
            <g className={land ? 'a-land' : undefined} style={land ? ({ '--d': '320ms' } as CSSProperties) : undefined}>
              {state === 'held' ? (
                <>
                  <circle className="rd-case rd-o" r={9} />
                  <circle className="rd-paper rd-o" r={9} />
                </>
              ) : (
                <>
                  <circle className="rd-case" r={11} />
                  <circle className="rd-paper" r={8.5} />
                  <circle className="rd-red" r={5.5} />
                </>
              )}
            </g>
          </g>
        </g>
      ) : null}
    </g>
  );
}

const TRI = 'M0 -26L26 18H-26z';
const ARC = 'M92 70C130 94 170 92 200 77';
const ARROW = 'M0 0l-23 -8v16z';

/**
 * The two stations at the foot of the view, first time on a phone. A station fills and takes a tick only when the code
 * has been seen from there; an arc leads to the open one, and a press on it draws the arc once more.
 */
export function CameraStations({ seen }: { /** the code has been seen from station 1, from station 2 */ seen: readonly [boolean, boolean] }) {
  const { t } = useT();
  const [replay, setReplay] = useState(0);
  const last = useRef<readonly [boolean, boolean] | null>(null);
  useEffect(() => {
    last.current = seen;
  });
  const both = seen[0] && seen[1];
  const one = seen[0] !== seen[1];
  const lands = (i: 0 | 1): boolean => seen[i] && (last.current ? !last.current[i] : !seen[1 - i]);
  const again = replay > 0;

  const station = (i: 0 | 1, x: number, side: number) => (
    <g key={i} transform={`translate(${x} 40)`}>
      <path className="cs" d={TRI} />
      <path className={seen[i] ? 'c-st is-done' : 'c-st'} d={TRI} />
      {seen[i] ? (
        <path className={lands(i) ? 'c-tick a-land' : 'c-tick'} d="M-9 4l6 7L9 -5" />
      ) : (
        <>
          <circle className="cs-d" cy={4} r={6.5} />
          <circle className="c-sd" cy={4} r={4} />
        </>
      )}
      <g className="c-tag" transform={`translate(${side * 45} 5)`}>
        <rect x={-13} y={-13} width={26} height={26} />
        <text y={1}>{i + 1}</text>
      </g>
    </g>
  );

  const move = (
    <g key={replay} className="c-move">
      <path className="cs cs-arc a-draw" pathLength={1} style={{ '--d': again ? '0ms' : '240ms', '--t': again ? '460ms' : '400ms' } as CSSProperties} d={ARC} />
      <path className="c-arc a-draw" pathLength={1} style={{ '--d': again ? '0ms' : '240ms', '--t': again ? '460ms' : '400ms' } as CSSProperties} d={ARC} />
      <g transform="translate(217 68) rotate(-26.6)">
        <g className="a-appear" style={{ '--d': again ? '460ms' : '620ms' } as CSSProperties}>
          <path className="cs cs-arw" d={ARROW} />
          <path className="c-arw" d={ARROW} />
        </g>
      </g>
    </g>
  );

  return (
    <div className={both ? 'cam-st is-leaving' : 'cam-st'}>
      <svg viewBox="0 0 328 96" aria-hidden="true" focusable="false">
        {one ? seen[1] ? <g transform="translate(328 0) scale(-1 1)">{move}</g> : move : null}
        {station(0, 64, -1)}
        {station(1, 264, 1)}
      </svg>
      {one ? (
        <button
          type="button"
          className={seen[0] ? 'cam-go' : 'cam-go is-left'}
          aria-label={seen[0] ? t('Station 2: move right', 'स्टेशन 2: दाईं ओर जाएँ') : t('Station 1: move left', 'स्टेशन 1: बाईं ओर जाएँ')}
          onClick={() => setReplay((n) => n + 1)}
        />
      ) : null}
    </div>
  );
}

/** The short red sight line from the open station toward the red dot on the code. */
export function SightLine({
  from,
  to,
  animate = true,
  delayMs = 300,
}: {
  from: [number, number];
  to: [number, number];
  animate?: boolean;
  /** 300 on arrival; 640 for the line from station 2, after the arc */
  delayMs?: number;
}) {
  const { x1, y1, x2, y2 } = sightLine(from, to);
  const d = `M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}`;
  const style = animate ? ({ '--d': `${delayMs}ms`, '--t': '600ms' } as CSSProperties) : undefined;
  const cls = animate ? ' a-draw' : '';
  return (
    <svg className="cam-sight" aria-hidden="true" focusable="false">
      <path className={`sl-case${cls}`} pathLength={1} style={style} d={d} />
      <path className={`sl${cls}`} pathLength={1} style={style} d={d} />
    </svg>
  );
}
