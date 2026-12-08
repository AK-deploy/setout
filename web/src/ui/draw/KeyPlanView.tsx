import { pairOf, WORDS } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { keyPlan, type GridLine, type PlanMark, type PlanViewpoint } from './keyplan';
import './draw.css';

export interface KeyPlanProps {
  gridX: readonly GridLine[];
  gridZ: readonly GridLine[];
  mark: PlanMark;
  /** The element's grid reference, e.g. "B3": said in the label for screen readers. */
  grid: string;
  /** The width of the drawing: under 80 is the row size, without bubbles and arrow. Default 150. */
  size?: number;
  viewpoint?: PlanViewpoint;
  /** The element is a solid ink mark, not red pen: for a finding that needs no one (a pass, a not assessed). */
  plain?: boolean;
}

const r1 = (v: number): number => Math.round(v * 10) / 10;

/** The grid with one element in red pen: at full size with grid bubbles and the viewpoint arrow, at row size without them. */
export function KeyPlan({ gridX, gridZ, mark, grid, size = 150, viewpoint, plain }: KeyPlanProps) {
  const { t } = useT();
  const g = keyPlan(gridX, gridZ, mark, size, viewpoint);
  const m = g.mark;
  const markClass = plain ? 'kp-mark-plain' : 'kp-mark';
  return (
    <svg
      className={g.small ? 'keyplan keyplan--small' : 'keyplan'}
      width={g.width}
      height={g.height}
      viewBox={`0 0 ${g.width} ${g.height}`}
      role="img"
      aria-label={t(...pairOf(WORDS.planAria, { grid }))}
    >
      {g.lines.map((l, i) => (
        <line key={`l${i}`} className="kp-grid" x1={r1(l.x1)} y1={r1(l.y1)} x2={r1(l.x2)} y2={r1(l.y2)} strokeDasharray={g.small ? undefined : '9 3 2 3'} />
      ))}
      {g.bubbles.map((b, i) => (
        <g key={`b${i}`}>
          <circle className="kp-bubble" cx={r1(b.cx)} cy={r1(b.cy)} r={b.r} />
          <text x={r1(b.cx)} y={r1(b.cy + 5.5)} textAnchor="middle">
            {b.name}
          </text>
        </g>
      ))}
      <rect className="kp-mark-edge" x={r1(m.x - 1.5)} y={r1(m.y - 1.5)} width={r1(m.w + 3)} height={r1(m.h + 3)} />
      <rect className={markClass} x={r1(m.x)} y={r1(m.y)} width={r1(m.w)} height={r1(m.h)} />
      {g.arrow ? (
        <>
          <path className="kp-arrow" d={`M${g.arrow.points.map((p) => `${r1(p[0])} ${r1(p[1])}`).join(' L')} Z`} />
          <text x={r1(g.arrow.label.x)} y={r1(g.arrow.label.y)} textAnchor={g.arrow.label.anchor}>
            {g.arrow.label.text}
          </text>
        </>
      ) : null}
    </svg>
  );
}
