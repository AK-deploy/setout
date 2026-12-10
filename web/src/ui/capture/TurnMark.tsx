import { useT } from '../../lib/i18n';
import { SITE } from './site-words';
import { tell } from './words';
import './site.css';

const rad = (d: number): number => (d * Math.PI) / 180;
const r1 = (v: number): number => Math.round(v * 10) / 10;

/** The geometry of the turn mark in its 132 by 70 box: the arc from 26 to 154 degrees, an arrowhead at each end pointing on along it, and where the two keys stand. */
export function turnGeometry(): { d: string; left: string; right: string; keys: { dir: -1 | 1; x: number; y: number }[] } {
  const cx = 66, cy = 44, rx = 52, ry = 30, f = 26; // the arc runs from 26 to 154 degrees
  const pt = (d: number): [number, number] => [cx + rx * Math.cos(rad(d)), cy - ry * Math.sin(rad(d))];
  const [rx0, ry0] = pt(f);
  const [lx0, ly0] = pt(180 - f);
  const arrow = (x: number, y: number, side: -1 | 1): string => {
    // a head at the end of the arc, pointing on along it
    const tx = side * rx * Math.sin(rad(f));
    const ty = ry * Math.cos(rad(f));
    const l = Math.hypot(tx, ty);
    const u = [tx / l, ty / l] as const;
    const n = [-u[1], u[0]] as const;
    const tip = [x + u[0] * 11, y + u[1] * 11] as const;
    const b1 = [x - u[0] * 5 + n[0] * 10, y - u[1] * 5 + n[1] * 10] as const;
    const b2 = [x - u[0] * 5 - n[0] * 10, y - u[1] * 5 - n[1] * 10] as const;
    return `${r1(tip[0])},${r1(tip[1])} ${r1(b1[0])},${r1(b1[1])} ${r1(b2[0])},${r1(b2[1])}`;
  };
  return {
    d: `M${r1(lx0)} ${r1(ly0)}A${rx} ${ry} 0 0 1 ${r1(rx0)} ${r1(ry0)}`,
    left: arrow(lx0, ly0, -1),
    right: arrow(rx0, ry0, 1),
    keys: [
      { dir: -1, x: r1(lx0 - 8), y: r1(ly0 + 6) },
      { dir: 1, x: r1(rx0 + 8), y: r1(ry0 + 6) },
    ],
  };
}

/** The turn mark drawn on the scene: a paper line in an ink casing with two arrowheads and a 48 px key under each, so the scene turns without a drag. */
export function TurnMark(props: { onTurn: (dir: -1 | 1) => void }) {
  const { t } = useT();
  const { d, left, right, keys } = turnGeometry();
  return (
    <div className="turn">
      <svg viewBox="0 0 132 70" aria-hidden="true" focusable="false">
        <path className="tc" d={d} />
        <polygon className="tc" points={left} />
        <path className="tl" d={d} />
        <polygon className="tl tp" points={left} />
        <polygon className="tc" points={right} />
        <polygon className="tl tp" points={right} />
      </svg>
      {keys.map((k) => (
        <button
          key={k.dir}
          type="button"
          className="turn-k"
          style={{ left: `${k.x}px`, top: `${k.y}px` }}
          aria-label={tell(t, k.dir === -1 ? SITE.turnLeft : SITE.turnRight)}
          onClick={() => props.onTurn(k.dir)}
        />
      ))}
    </div>
  );
}
