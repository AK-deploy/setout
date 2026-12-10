import { useId, useImperativeHandle, useLayoutEffect, useRef, useState, type CSSProperties, type Ref } from 'react';
import { cx } from '../kit/cx';
import { leaderCasing, tagSize, type Rect4 } from './sight';
import './sight.css';

export interface SightFrame {
  width: number;
  height: number;
  /** one per bubble, in the order of `names`: the bubble's centre and where its chain line starts, in CSS pixels of the layer */
  bubbles: { x: number; y: number; fromX: number; fromY: number }[];
  /** the reticle's centre; absent: nothing is sighted */
  reticle?: { x: number; y: number };
}

export interface SightHandle {
  /** Place the bubbles, the chain lines and the reticle. Called once per drawn frame; it writes attributes and styles, it renders nothing. */
  place(frame: SightFrame): void;
  /** The widths of the mark's and the level's text as drawn now. */
  textWidths(): [number, number];
}

export interface SightLayerProps {
  ref?: Ref<SightHandle>;
  names: readonly string[];
  /** the tag: the mark ('B3', 'C2-C3') and its level ('+6.450'), and where the layout put it */
  tag?: { mark: string; level?: string; rows: boolean; at: [number, number] };
  /** the cue of M2: where the reticle starts (CSS pixels of the layer); absent, no cue */
  cueFrom?: { x: number; y: number };
  /** start the cue's motion */
  go?: boolean;
  /** the ring stands on the reticle, at rest: no press has been made in this session */
  rest?: boolean;
  /** counts the presses: each change closes the ring once on the reticle (160 ms), and it is gone */
  press?: number;
}

const r1 = (v: number): number => Math.round(v * 10) / 10;

/** The level mark: a short bar over a small triangle, at (x, y). */
const levelMark = (x: number, y: number): string => `M${x} ${y + 8}h14M${x + 7} ${y + 8}l-5.500 -9h11z`;

interface TagGeometry {
  w: number;
  h: number;
  tg: { x: number; y: number };
  tl?: string;
  lvm?: string;
  tv?: { x: number; y: number };
}

/** The tag's drawing for its three cases: no level, one row, two rows. */
function tagGeometry(rows: boolean, hasLevel: boolean, w1: number, w2: number): TagGeometry {
  const pad = 12;
  const [w, h] = tagSize(rows, w1, hasLevel ? w2 : 0);
  if (!hasLevel) return { w, h, tg: { x: pad, y: 1 } };
  if (!rows) {
    const first = pad * 2 + w1;
    return {
      w,
      h,
      tg: { x: pad, y: 1 },
      tl: `M${first} -16v32`,
      lvm: levelMark(first + 10, -8),
      tv: { x: first + 30, y: 1 },
    };
  }
  return {
    w,
    h,
    tg: { x: pad, y: -15 },
    tl: `M0 0h${w}`,
    lvm: levelMark(pad, 8),
    tv: { x: pad + 20, y: 17 },
  };
}

/** The layer over the canvas: the grid bubbles on their chain lines, the reticle and its tag. Moved by `place`, once per drawn frame. */
export function SightLayer({ ref, names, tag, cueFrom, go, rest, press }: SightLayerProps) {
  const svg = useRef<SVGSVGElement>(null);
  const sight = useRef<SVGGElement>(null);
  const chains = useRef<(SVGLineElement | null)[]>([]);
  const bubs = useRef<(SVGGElement | null)[]>([]);
  const tg = useRef<SVGTextElement>(null);
  const tv = useRef<SVGTextElement>(null);
  const placed = useRef(false);
  const mark = tag?.mark;
  const level = tag?.level;
  // the first render: ten pixels a character, corrected by the layout effect below
  const [widths, setWidths] = useState<[number, number]>([(mark?.length ?? 0) * 10, (level?.length ?? 0) * 10]);

  const measure = (): [number, number] => [
    tg.current ? tg.current.getComputedTextLength() : 0,
    tv.current ? tv.current.getComputedTextLength() : 0,
  ];

  useLayoutEffect(() => {
    // nothing is sighted until `place` has given a reticle
    if (!placed.current && sight.current) sight.current.style.visibility = 'hidden';
  }, []);

  useLayoutEffect(() => {
    if (mark === undefined) return;
    const w = measure();
    setWidths((old) => (old[0] === w[0] && old[1] === w[1] ? old : w));
  }, [mark, level]);

  useImperativeHandle(
    ref,
    (): SightHandle => ({
      place(frame) {
        placed.current = true;
        const el = svg.current;
        if (!el) return;
        el.setAttribute('width', String(frame.width));
        el.setAttribute('height', String(frame.height));
        el.setAttribute('viewBox', `0 0 ${frame.width} ${frame.height}`);
        frame.bubbles.forEach((b, i) => {
          const line = chains.current[i];
          if (line) {
            line.setAttribute('x1', String(b.fromX));
            line.setAttribute('y1', String(b.fromY));
            line.setAttribute('x2', String(b.x));
            line.setAttribute('y2', String(b.y));
          }
          bubs.current[i]?.setAttribute('transform', `translate(${b.x} ${b.y})`);
        });
        const s = sight.current;
        if (!s) return;
        if (frame.reticle) {
          s.style.setProperty('--x', `${frame.reticle.x}px`);
          s.style.setProperty('--y', `${frame.reticle.y}px`);
          s.style.visibility = '';
        } else {
          s.style.visibility = 'hidden';
        }
      },
      textWidths: measure,
    }),
    [],
  );

  const geo = tag ? tagGeometry(tag.rows, tag.level !== undefined && tag.level !== '', widths[0], widths[1]) : undefined;
  const cueStyle = cueFrom ? ({ '--x0': `${cueFrom.x}px`, '--y0': `${cueFrom.y}px` } as CSSProperties) : undefined;
  const ringKey = `r${press ?? 0}`;
  const reticle = (
    <>
      <circle key={ringKey} className="rg" r={15} />
      <path className="hr" d="M-30 0h14M16 0h14M0 -30v14M0 16v14" />
    </>
  );

  return (
    <svg
      ref={svg}
      className={cx('sg', cueFrom && 'is-cue', go && 'sg-go', !cueFrom && !press && rest && 'is-rest', !cueFrom && press ? 'is-press' : undefined)}
      aria-hidden="true"
      focusable="false"
    >
      <g className="sg-grid">
        {names.map((name, i) => (
          <g key={`${i}${name}`}>
            <line
              className="chain"
              ref={(n) => {
                chains.current[i] = n;
              }}
            />
            <g
              className="sg-bub"
              ref={(n) => {
                bubs.current[i] = n;
              }}
            >
              <circle className="bub" r={11.5} />
              <text className="bubt" y={1}>
                {name}
              </text>
            </g>
          </g>
        ))}
      </g>
      <g className="sight" ref={sight} style={cueStyle}>
        <g className="cs">{reticle}</g>
        <g className="in">{reticle}</g>
        {tag && geo ? (
          <g className="tagb" style={{ transform: `translate(${tag.at[0]}px, ${tag.at[1]}px)` }}>
            <rect x={0} y={-geo.h / 2} width={geo.w} height={geo.h} />
            {geo.tl ? <path className="tl" d={geo.tl} /> : null}
            <text className="tg" ref={tg} x={geo.tg.x} y={geo.tg.y}>
              {tag.mark}
            </text>
            {geo.lvm ? <path className="lvm" d={geo.lvm} /> : null}
            {geo.tv ? (
              <text className="tv" ref={tv} x={geo.tv.x} y={geo.tv.y}>
                {tag.level}
              </text>
            ) : null}
          </g>
        ) : null}
      </g>
    </svg>
  );
}

const pathOf = (pts: readonly [number, number][]): string => `M${pts.map((p) => `${r1(p[0])} ${r1(p[1])}`).join('L')}`;

/** The leader from the reticle to its entry, drawn again whenever its route changes; the model is broken under it by a paper casing. */
export function SightLeader({
  route,
  clip,
  drawMs = 300,
  delayMs = 0,
}: {
  route?: readonly [number, number][];
  /** the model's box, in the leader's own pixels: the paper casing is drawn inside it only */
  clip?: Rect4;
  drawMs?: number;
  delayMs?: number;
}) {
  const id = useId().replace(/[^A-Za-z0-9]/g, '');
  if (!route || route.length === 0) return null;
  const d = pathOf(route);
  const last = route[route.length - 1]!;
  const casing = clip ? leaderCasing(route) : [];
  const style = { '--ld': `${drawMs}ms`, '--b': `${delayMs}ms` } as CSSProperties;
  return (
    <svg className="sg-leader is-drawn" aria-hidden="true" focusable="false" style={style}>
      {clip && casing.length >= 2 ? (
        <>
          <clipPath id={id}>
            <rect x={clip[0] + 2} y={clip[1] + 2} width={Math.max(0, clip[2] - clip[0] - 4)} height={Math.max(0, clip[3] - clip[1] - 4)} />
          </clipPath>
          <path key={`c${d}`} className="lc" pathLength={1} d={pathOf(casing)} clipPath={`url(#${id})`} />
        </>
      ) : null}
      <path key={d} className="ld" pathLength={1} d={d} />
      <circle key={`e${d}`} className="le" r={3.5} cx={last[0]} cy={last[1]} />
    </svg>
  );
}
