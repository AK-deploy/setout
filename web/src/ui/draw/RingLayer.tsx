import { useId, type MouseEvent } from 'react';
import { hullPoints, type Box4 } from './picture';
import { placePlates, ringStrokes, PLATE_H, type RingItem } from './rings';
import './draw.css';

export interface RingsProps {
  items: readonly RingItem[];
  imgW: number;
  imgH: number;
  /** How far the rings stand off the outlines (see ringGrowPx). */
  growPx: number;
  /** The visible window, in picture pixels. */
  bounds: { left: number; top: number; right: number; bottom: number };
  avoid?: readonly Box4[];
  hrefFor?: (n: number) => string;
  onPick?: (n: number) => void;
}

const r1 = (v: number): number => Math.round(v * 10) / 10;
const area = (b: RingItem['box']): number => (b[2] - b[0]) * (b[3] - b[1]);

/** For each item a ring of white inside ink along the element's outline, then its numbered plate. Drawn inside a PictureFrame's SVG. */
export function Rings({ items, imgW, imgH, growPx, bounds, avoid, hrefFor, onPick }: RingsProps) {
  const uid = useId().replace(/[^A-Za-z0-9]/g, '');
  const s = ringStrokes(growPx);
  const plates = placePlates(items, imgW, imgH, { ...bounds, growPx, ...(avoid ? { avoid } : {}) });
  const bigFirst = items.map((item, i) => ({ item, i })).sort((a, b) => area(b.item.box) - area(a.item.box) || a.i - b.i);

  return (
    <g className="pu-rings">
      {bigFirst.map(({ item }) => {
        const points = hullPoints(item.hull, imgW, imgH);
        const id = `${uid}c${item.n}`;
        return (
          <g key={item.n} data-n={item.n} mask={`url(#${id})`}>
            <defs>
              <mask id={id} maskUnits="userSpaceOnUse" x={0} y={0} width={imgW} height={imgH}>
                <rect width={imgW} height={imgH} fill="white" />
                <polygon points={points} fill="black" stroke="black" strokeLinejoin="round" strokeWidth={r1(s.mask)} />
              </mask>
            </defs>
            <polygon className="pu-ring pu-ink" points={points} strokeWidth={r1(s.inkOuter)} />
            <polygon className="pu-ring pu-paper" points={points} strokeWidth={r1(s.paper)} />
            <polygon className="pu-ring pu-ink" points={points} strokeWidth={r1(s.inkInner)} />
          </g>
        );
      })}
      {items.map((item, i) => {
        const p = plates[i]!;
        const text = item.plate ?? String(item.n);
        const box = (g: number) => ({
          x: r1(p.x - p.w / 2 - g),
          y: r1(p.y - PLATE_H / 2 - g),
          width: p.w + 2 * g,
          height: PLATE_H + 2 * g,
          rx: 4 + g,
        });
        const click = (e: MouseEvent<Element>) => {
          if (!onPick || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          onPick(item.n);
        };
        return (
          <a
            key={item.n}
            className="pu-plate"
            data-n={item.n}
            {...(item.cannot ? { 'data-cannot': 'true' } : {})}
            href={hrefFor ? hrefFor(item.n) : `#f${item.n}`}
            aria-label={item.label}
            onClick={click}
          >
            <rect className="pu-hit" x={r1(p.x - Math.max(48, p.w) / 2)} y={r1(p.y - 24)} width={Math.max(48, p.w)} height={48} />
            {item.cannot ? (
              <>
                <rect className="pu-f-paper" {...box(2)} />
                <rect className="pu-f-paper pu-ink" {...box(0)} strokeWidth={2} strokeDasharray="5 3" />
              </>
            ) : (
              <>
                <rect className="pu-f-ink" {...box(3)} />
                <rect className="pu-f-paper" {...box(2)} />
                <rect className="pu-f-pen" {...box(0)} />
              </>
            )}
            <text className={item.cannot ? 'pu-f-ink' : 'pu-f-paper'} x={r1(p.x)} y={r1(p.y + 6.5)} textAnchor="middle" fontSize={19}>
              {text}
            </text>
          </a>
        );
      })}
    </g>
  );
}
