import { pairOf, WORDS } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { keyPlan, type GridLine, type PlanMark, type PlanViewpoint } from './keyplan';
import './draw.css';
import './keyplan.css';
import { HatchPattern, hatchFill, useHatchId } from './Hatch';

export interface KeyPlanProps {
  gridX: readonly GridLine[];
  gridZ: readonly GridLine[];
  /** The element; absent for the bare grid (a job's thumbnail). */
  mark?: PlanMark;
  /** The element's grid reference, e.g. "B3": said in the label for screen readers. */
  grid?: string;
  /** The width of the drawing: under 80 is the row size, without bubbles and arrow. Default 150. */
  size?: number;
  viewpoint?: PlanViewpoint;
  /** The element is a solid ink mark, not red pen: for a finding that needs no one (a pass, a not assessed). */
  plain?: boolean;
  /** The whole accessible name; when absent it is 'Key plan: {grid}'. */
  label?: string;
  /** Decoration: hidden from a screen reader (a list row whose words already name the element). */
  decorative?: boolean;
  /** A finding's number on a red plate beside the mark, at full size only. */
  plate?: number;
}

const r1 = (v: number): number => Math.round(v * 10) / 10;

/** The grid with one element in red pen: at full size with grid bubbles and the viewpoint arrow, at row size without them. */
export function KeyPlan({ gridX, gridZ, mark, grid, size = 150, viewpoint, plain, label, decorative, plate }: KeyPlanProps) {
  const { t } = useT();
  const hid = useHatchId('pen');
  const g = keyPlan(gridX, gridZ, mark, size, viewpoint);
  const m = g.mark;
  const markClass = plain ? 'kp-mark-plain' : 'kp-mark';
  const hatched = m !== undefined && m.bay && !plain;
  const access = decorative
    ? { 'aria-hidden': true as const, focusable: 'false' as const }
    : { role: 'img' as const, 'aria-label': label ?? t(...pairOf(WORDS.planAria, { grid: grid ?? '' })) };
  return (
    <svg
      className={g.small ? 'kp kp-mini keyplan keyplan--small' : 'kp keyplan'}
      width={g.width}
      height={g.height}
      viewBox={`0 0 ${g.width} ${g.height}`}
      {...access}
    >
      {hatched ? (
        <defs>
          <HatchPattern kind="pen" id={hid} />
        </defs>
      ) : null}
      {g.lines.map((l, i) => (
        <line key={`l${i}`} className="chain kp-grid" x1={r1(l.x1)} y1={r1(l.y1)} x2={r1(l.x2)} y2={r1(l.y2)} />
      ))}
      {g.cols.map((c, i) => (
        <rect key={`c${i}`} className="kp-col" x={r1(c.x)} y={r1(c.y)} width={c.w} height={c.h} />
      ))}
      {g.bubbles.map((b, i) => (
        <g key={`b${i}`}>
          <circle className="bub kp-bubble" cx={r1(b.cx)} cy={r1(b.cy)} r={b.r} />
          <text className="bubt" x={r1(b.cx)} y={r1(b.cy + 1)}>
            {b.name}
          </text>
        </g>
      ))}
      {m ? (
        <>
          <rect className="kp-mark-edge" x={r1(m.x - 1.5)} y={r1(m.y - 1.5)} width={r1(m.w + 3)} height={r1(m.h + 3)} />
          {hatched ? (
            <rect className="kp-mark kp-bay" x={r1(m.x + 3)} y={r1(m.y + 3)} width={r1(m.w - 6)} height={r1(m.h - 6)} style={{ fill: hatchFill(hid) }} />
          ) : (
            <rect className={markClass} x={r1(m.x)} y={r1(m.y)} width={r1(m.w)} height={r1(m.h)} />
          )}
        </>
      ) : null}
      {g.arrow ? (
        <g className="kp-view">
          <path className="kp-arrow" d={`M${g.arrow.points.map((p) => `${r1(p[0])} ${r1(p[1])}`).join(' L')} Z`} />
          <text className="kp-vt" x={r1(g.arrow.label.x)} y={r1(g.arrow.label.y)} textAnchor={g.arrow.label.anchor}>
            {g.arrow.label.text}
          </text>
        </g>
      ) : null}
      {plate !== undefined && !g.small && m ? (
        <g className="kp-plate">
          <path d={`M${r1(m.x + m.w / 2 + 6)} ${r1(m.y + m.h / 2 - 6)}l8 -8`} />
          <rect x={r1(m.x + m.w / 2 + 12)} y={r1(m.y + m.h / 2 - 34)} width={34} height={26} />
          <text x={r1(m.x + m.w / 2 + 29)} y={r1(m.y + m.h / 2 - 20)}>
            {plate}
          </text>
        </g>
      ) : null}
    </svg>
  );
}
