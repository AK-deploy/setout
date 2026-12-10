import { useId, type CSSProperties, type MouseEvent } from 'react';
import { hullPoints, type Box4 } from './picture';
import { placePlates, ringStrokes, PLATE_H, type RingItem } from './rings';
import './draw.css';
import './rings.css';

export interface RingTiming {
  /** when the first ring starts, ms */
  at: number;
  /** between one ring and the next */
  step: number;
  /** how long a ring takes */
  ring: number;
  /** a plate lands this long after its ring starts */
  plate: number;
}

export const RING_M9: RingTiming = { at: 300, step: 110, ring: 340, plate: 300 };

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
  /** The rings close in the order of items and each plate lands after its ring starts: `true` is M9 (RING_M9); a timing of its own for another sequence (the start picture). */
  animate?: boolean | RingTiming;
}

const r1 = (v: number): number => Math.round(v * 10) / 10;
const area = (b: RingItem['box']): number => (b[2] - b[0]) * (b[3] - b[1]);
const cls = (...c: (string | false | undefined)[]): string => c.filter(Boolean).join(' ');

/**
 * For each item a ring (a paper line in an ink casing) along the element's outline, then its plate on a leader.
 * Rings and leaders are drawn in two passes for the whole picture: every ink casing, then every paper line.
 * Drawn inside a PictureFrame's SVG.
 */
export function Rings({ items, imgW, imgH, growPx, bounds, avoid, hrefFor, onPick, animate }: RingsProps) {
  const uid = useId().replace(/[^A-Za-z0-9]/g, '');
  const tm = animate === true ? RING_M9 : animate || undefined;
  const s = ringStrokes(growPx);
  const plates = placePlates(items, imgW, imgH, { ...bounds, growPx, ...(avoid ? { avoid } : {}) });
  const bigFirst = items.map((item, i) => ({ item, i })).sort((a, b) => area(b.item.box) - area(a.item.box) || a.i - b.i);
  const at = new Map(items.map((item, i) => [item.n, (tm?.at ?? 0) + i * (tm?.step ?? 0)]));
  const ringProps = (item: RingItem) =>
    tm
      ? ({
          style: { '--d': `${at.get(item.n)}ms`, '--t': `${tm.ring}ms` } as CSSProperties,
          ...(item.cannot ? {} : { pathLength: 1 }),
        } as const)
      : {};
  const ringClass = (item: RingItem, tone: 'pu-ink' | 'pu-paper'): string =>
    cls('pu-ring', tone, item.cannot && 'cj', tm && (item.cannot ? 'a-wipe-r' : 'a-draw'));
  const leadStyle = (n: number): { className?: string; style?: CSSProperties } =>
    tm ? { style: { '--d': `${(at.get(n) ?? 0) + tm.plate}ms` } as CSSProperties } : {};

  return (
    <g className="pu-rings">
      <defs>
        {items.map((item) => {
          const points = hullPoints(item.hull, imgW, imgH);
          const mask = (id: string, w: number) => (
            <mask key={id} id={id} maskUnits="userSpaceOnUse" x={0} y={0} width={imgW} height={imgH}>
              <rect width={imgW} height={imgH} fill="white" />
              <polygon points={points} fill="black" stroke="black" strokeLinejoin="round" strokeWidth={r1(w)} />
            </mask>
          );
          return [mask(`${uid}c${item.n}`, s.mask), mask(`${uid}l${item.n}`, s.inkInner)];
        })}
      </defs>
      <g className="ring pu-cases">
        {bigFirst.map(({ item }) => (
          <polygon
            key={item.n}
            className={ringClass(item, 'pu-ink')}
            data-n={item.n}
            points={hullPoints(item.hull, imgW, imgH)}
            strokeWidth={r1(s.inkOuter)}
            mask={`url(#${uid}c${item.n})`}
            {...(item.cannot ? { strokeDasharray: '16 10' } : {})}
            {...ringProps(item)}
          />
        ))}
      </g>
      <g className="ring pu-lites">
        {bigFirst.map(({ item }) => (
          <polygon
            key={item.n}
            className={ringClass(item, 'pu-paper')}
            data-n={item.n}
            points={hullPoints(item.hull, imgW, imgH)}
            strokeWidth={r1(s.paper)}
            mask={`url(#${uid}l${item.n})`}
            {...(item.cannot ? { strokeDasharray: '12 14', strokeDashoffset: -2 } : {})}
            {...ringProps(item)}
          />
        ))}
      </g>
      <g className="pu-leads">
        {(['pl-c', 'pl-l'] as const).map((pass) =>
          items.map((item, i) => {
            const p = plates[i]!;
            const lead = `M${r1(p.leader.x1)} ${r1(p.leader.y1)}L${r1(p.leader.x2)} ${r1(p.leader.y2)}`;
            return <path key={`${pass}${item.n}`} className={cls(pass, tm && 'a-appear')} data-n={item.n} d={lead} {...leadStyle(item.n)} />;
          }),
        )}
      </g>
      {items.map((item, i) => {
        const p = plates[i]!;
        const text = item.plate ?? String(item.n);
        const click = (e: MouseEvent<Element>) => {
          if (!onPick || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          onPick(item.n);
        };
        return (
          <a
            key={item.n}
            className={cls('pu-plate', tm && 'a-land')}
            data-n={item.n}
            {...(item.cannot ? { 'data-cannot': 'true' } : {})}
            href={hrefFor ? hrefFor(item.n) : `#f${item.n}`}
            aria-label={item.label}
            onClick={click}
            {...leadStyle(item.n)}
          >
            <rect className="pu-hit" x={r1(p.x - Math.max(48, p.w) / 2)} y={r1(p.y - 24)} width={Math.max(48, p.w)} height={48} />
            <g className={item.cannot ? 'pp cj' : item.ok ? 'pp ok' : 'pp nb'}>
              <rect x={r1(p.x - p.w / 2)} y={r1(p.y - PLATE_H / 2)} width={p.w} height={PLATE_H} />
              <text x={r1(p.x)} y={r1(p.y + 1)}>
                {text}
              </text>
            </g>
          </a>
        );
      })}
    </g>
  );
}
