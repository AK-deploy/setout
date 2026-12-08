import { type ReactNode, useEffect, useRef, useState } from 'react';
import type { Box, Direction } from '../../../shared/findings';
import { useT } from '../lib/i18n';

/**
 * Numbered markers, leader lines and corner ticks (docs/DESIGN.md 4.7). The same number is on the picture, on the row
 * of the list and in the legend line "Numbers match the list below". Tapping either one selects the other.
 *
 * PROPS CONTRACT (the Live view and the check page are built on this file; build on it, do not fork it)
 *
 *   MarkerDisc      A DOM disc for a row or a legend: 32 px, 2 px ink border, mono 15/700. `active` fills it ink.
 *                   { n: number; active?: boolean }       A <span>, aria-hidden: put it inside the row's own button.
 *
 *   MarkedPicture   The box a picture sits in, with its markers drawn over it.
 *                   { children: ReactNode;                the <img> or <canvas>
 *                     items?: PictureMark[];              what to mark (see below); none -> a plain framed picture
 *                     active?: number;                    the selected number (the same state the list rows use)
 *                     onPick?: (n: number) => void;       called when a marker is pressed
 *                     ratio?: string;                     CSS aspect-ratio, e.g. '4 / 3', so the box has a height before the picture loads
 *                     className?: string }
 *                   It reads its own pixel size, so every stroke is true pixels and the disc is 32 px on any screen.
 *
 *   PictureMark     { n; label; box?; hull?; offsetCm?; direction? }   `n` is the disc number and the row number;
 *                   `label` is the accessible name. Each field draws only what it is:
 *                     box        the corner-tick frame (four L ticks, 12 px legs, 3 px ink with a 1.5 px white outline),
 *                                the 2 px leader line and the 32 px disc. No box: nothing is drawn for that item.
 *                     hull       the design outline, a thin dashed line, for the selected item only, so a diagonal
 *                                element is still outlined exactly. Optional.
 *                     offsetCm + direction (left, right, up, down)
 *                                a dimension line with end ticks and a plate that carries the centimetres, drawn for
 *                                the selected item only, in 200 ms (none under reduced motion). The line is a symbol,
 *                                not a scale: the picture is a perspective view, so its length means nothing and the
 *                                label does. `nearer` and `farther` have no direction on the picture and draw nothing.
 *                   The selected item: frame 4 px, disc filled ink, drawn last so it sits on top.
 *
 *   NumbersLegend   One line under a picture: "Numbers match the list below". { where?: 'below' | 'above' }
 *
 *   itemsFromFindings(findings, marks?)  Finding[] (and the run's marks, for their hulls) -> PictureMark[].
 *
 * Colour: every colour here is a class in styles.css (block "Markers and pictures"), none is in this file.
 */

export interface PictureMark {
  n: number;
  label: string;
  /** Normalised box, each value 0 to 1: left, top, right, bottom. */
  box?: Box | undefined;
  /** The design outline as seen by the camera, fractions of the picture. */
  hull?: [number, number][] | undefined;
  offsetCm?: number | undefined;
  direction?: Direction | undefined;
}

/** A disc with the row's number. It is not a control by itself: put it inside the row's button. */
export function MarkerDisc({ n, active = false }: { n: number; active?: boolean }) {
  return (
    <span className={`mark${active ? ' on' : ''}`} aria-hidden="true">
      {n}
    </span>
  );
}

interface Size {
  w: number;
  h: number;
}

const LEG = 12;
const DISC = 16;
const HIT = 22;
const SPAN = 72;

interface Placed {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** disc centre, and the point of the frame the leader runs to */
  dx: number;
  dy: number;
  px: number;
  py: number;
}

/**
 * Where the disc goes: out beyond a corner of the frame, trying the top left, top right, bottom left and bottom right,
 * then further out, and taking the first spot that is inside the picture and clear of the discs already placed.
 */
function place(box: Box, s: Size, taken: readonly [number, number][]): Placed {
  const x0 = box[0] * s.w;
  const y0 = box[1] * s.h;
  const x1 = Math.max(box[2] * s.w, x0 + 6);
  const y1 = Math.max(box[3] * s.h, y0 + 6);
  const inside = (x: number, y: number) => x >= DISC + 1 && x <= s.w - DISC - 1 && y >= DISC + 1 && y <= s.h - DISC - 1;
  const clear = (x: number, y: number) => taken.every(([tx, ty]) => Math.hypot(tx - x, ty - y) >= DISC * 2 + 2);
  let fallback: Placed | undefined;
  for (const reach of [DISC + 6, DISC * 2 + 10, DISC * 3 + 14]) {
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ] as const) {
      const px = sx < 0 ? x0 : x1;
      const py = sy < 0 ? y0 : y1;
      const dx = px + sx * reach;
      const dy = py + sy * reach;
      const here: Placed = { x0, y0, x1, y1, px, py, dx, dy };
      if (!inside(dx, dy)) continue;
      if (clear(dx, dy)) return here;
      fallback ??= here;
    }
  }
  const dx = Math.min(s.w - DISC - 1, Math.max(DISC + 1, x0 + DISC + 2));
  const dy = Math.min(s.h - DISC - 1, Math.max(DISC + 1, y0 + DISC + 2));
  return fallback ?? { x0, y0, x1, y1, px: x0, py: y0, dx, dy };
}

/** A leader line from the disc rim to the corner it names. */
function leader(p: Placed): [number, number, number, number] {
  const vx = p.px - p.dx;
  const vy = p.py - p.dy;
  const len = Math.hypot(vx, vy) || 1;
  return [p.dx + (vx / len) * (DISC + 1), p.dy + (vy / len) * (DISC + 1), p.px, p.py];
}

function Ticks({ p, className }: { p: Placed; className: string }) {
  const lx = Math.max(3, Math.min(LEG, (p.x1 - p.x0) / 2));
  const ly = Math.max(3, Math.min(LEG, (p.y1 - p.y0) / 2));
  const d = [
    `M${p.x0} ${p.y0 + ly}V${p.y0}H${p.x0 + lx}`,
    `M${p.x1 - lx} ${p.y0}H${p.x1}V${p.y0 + ly}`,
    `M${p.x1} ${p.y1 - ly}V${p.y1}H${p.x1 - lx}`,
    `M${p.x0 + lx} ${p.y1}H${p.x0}V${p.y1 - ly}`,
  ].join('');
  return <path className={className} d={d} />;
}

/** The dimension line: a run with an end tick at each end and the centimetres in a plate. Left, right, up, down only. */
function Dimension({ p, direction, label, s }: { p: Placed; direction: Direction; label: string; s: Size }) {
  if (direction === 'nearer' || direction === 'farther') return null;
  const horizontal = direction === 'left' || direction === 'right';
  const cx = (p.x0 + p.x1) / 2;
  const cy = (p.y0 + p.y1) / 2;
  const clampX = (v: number) => Math.min(s.w - 2, Math.max(2, v));
  const clampY = (v: number) => Math.min(s.h - 2, Math.max(2, v));
  let a: [number, number];
  let b: [number, number];
  if (horizontal) {
    const from = direction === 'left' ? p.x0 : p.x1;
    a = [clampX(from), cy];
    b = [clampX(direction === 'left' ? from - SPAN : from + SPAN), cy];
  } else {
    const from = direction === 'up' ? p.y0 : p.y1;
    a = [cx, clampY(from)];
    b = [cx, clampY(direction === 'up' ? from - SPAN : from + SPAN)];
  }
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const w = label.length * 8.6 + 16;
  // The plate sits beyond the far end of the line, so the line itself stays visible.
  const sx = Math.sign(b[0] - a[0]);
  const sy = Math.sign(b[1] - a[1]);
  const mx = Math.min(s.w - w / 2 - 1, Math.max(w / 2 + 1, horizontal ? b[0] + sx * (w / 2 + 4) : b[0]));
  const my = Math.min(s.h - 14, Math.max(14, horizontal ? b[1] : b[1] + sy * 17));
  const tick = 10;
  const end = (q: [number, number]) => (horizontal ? `M${q[0]} ${q[1] - tick / 2}v${tick}` : `M${q[0] - tick / 2} ${q[1]}h${tick}`);
  const run = `M${a[0]} ${a[1]}L${b[0]} ${b[1]}`;
  const ends = `${end(a)}${end(b)}`;
  return (
    <g className="dimension" aria-hidden="true">
      <path className="dim-halo" d={`${run}${ends}`} />
      <path className="dim-line" d={run} strokeDasharray={len} strokeDashoffset={0} />
      <path className="dim-end" d={ends} />
      <rect className="dim-plate" x={mx - w / 2} y={my - 13} width={w} height={26} />
      <text className="dim-text" x={mx} y={my} textAnchor="middle" dominantBaseline="central">
        {label}
      </text>
    </g>
  );
}

function MarkerLayer({ items, size, active, onPick }: { items: PictureMark[]; size: Size; active: number | undefined; onPick: ((n: number) => void) | undefined }) {
  const { t } = useT();
  // The selected item is drawn last, so it sits on top.
  const order = [...items].sort((a, b) => Number(a.n === active) - Number(b.n === active));
  const placed = new Map<number, Placed>();
  const taken: [number, number][] = [];
  for (const m of [...items].sort((a, b) => a.n - b.n)) {
    if (!m.box) continue;
    const p = place(m.box, size, taken);
    placed.set(m.n, p);
    taken.push([p.dx, p.dy]);
  }
  return (
    <svg className="marker-layer" viewBox={`0 0 ${size.w} ${size.h}`} width={size.w} height={size.h} role="group" aria-label={t('Numbered elements on this picture', 'इस तस्वीर के क्रमांकित हिस्से')}>
      {order.map((m) => {
        if (!m.box) return null;
        const on = m.n === active;
        const p = placed.get(m.n);
        if (!p) return null;
        const [lx0, ly0, lx1, ly1] = leader(p);
        const hull = on && m.hull ? m.hull.map(([x, y]) => `${(x * size.w).toFixed(1)},${(y * size.h).toFixed(1)}`).join(' ') : undefined;
        const press = () => onPick?.(m.n);
        return (
          <g
            key={m.n}
            className={`outline marker${on ? ' on' : ''}`}
            role="button"
            tabIndex={0}
            aria-label={`${m.n}: ${m.label}`}
            aria-pressed={on}
            onClick={press}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                press();
              }
            }}
          >
            {hull && <polygon className="marker-hull" points={hull} />}
            <line className="leader-halo" x1={lx0} y1={ly0} x2={lx1} y2={ly1} />
            <line className="leader" x1={lx0} y1={ly0} x2={lx1} y2={ly1} />
            <Ticks p={p} className="ticks-halo" />
            <Ticks p={p} className="ticks" />
            <circle className="hit" cx={p.dx} cy={p.dy} r={HIT} />
            <circle className="halo" cx={p.dx} cy={p.dy} r={DISC + 1} />
            <circle className="disc" cx={p.dx} cy={p.dy} r={DISC - 1.25} />
            <text className="disc-n" x={p.dx} y={p.dy} textAnchor="middle" dominantBaseline="central">
              {m.n}
            </text>
            {on && m.offsetCm && m.direction && <Dimension p={p} direction={m.direction} label={`${m.offsetCm} ${t('cm', 'सेमी')}`} s={size} />}
          </g>
        );
      })}
    </svg>
  );
}

/** The box a picture sits in, with its markers drawn over it. See the contract at the top of the file. */
export function MarkedPicture({
  children,
  items,
  active,
  onPick,
  ratio,
  className,
}: {
  children: ReactNode;
  items?: PictureMark[] | undefined;
  active?: number | undefined;
  onPick?: ((n: number) => void) | undefined;
  ratio?: string | undefined;
  className?: string | undefined;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size>({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const read = () => setSize((s) => (s.w === el.clientWidth && s.h === el.clientHeight ? s : { w: el.clientWidth, h: el.clientHeight }));
    read();
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={ref} className={`picture${className ? ` ${className}` : ''}`} style={ratio ? { aspectRatio: ratio } : undefined}>
      {children}
      {items && size.w > 0 ? <MarkerLayer items={items} size={size} active={active} onPick={onPick} /> : null}
    </div>
  );
}

/** One line under a picture that says what the numbers are. */
export function NumbersLegend({ where = 'below' }: { where?: 'below' | 'above' }) {
  const { t } = useT();
  return <p className="numbers-legend">{where === 'below' ? t('Numbers match the list below.', 'संख्याएँ नीचे की सूची से मेल खाती हैं।') : t('Numbers match the list above.', 'संख्याएँ ऊपर की सूची से मेल खाती हैं।')}</p>;
}

/** Findings (and the run's marks, for their outlines) -> what MarkedPicture draws. Draws only what the finding has. */
export function itemsFromFindings(
  findings: readonly { n: number; label: string; box?: Box | undefined; status: string; offsetCm?: number | undefined; direction?: Direction | undefined }[],
  marks?: readonly { n: number; hull: [number, number][]; box: Box }[],
): PictureMark[] {
  const byN = new Map((marks ?? []).map((m) => [m.n, m]));
  return findings.map((f) => ({
    n: f.n,
    label: f.label,
    box: f.box ?? byN.get(f.n)?.box,
    hull: byN.get(f.n)?.hull,
    offsetCm: f.status === 'shifted' ? f.offsetCm : undefined,
    direction: f.status === 'shifted' ? f.direction : undefined,
  }));
}

export type { Size as MarkerSize };
