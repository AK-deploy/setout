import { hatchFill, HatchPattern, useHatchId } from './Hatch';
import type { PaperShape } from './paper';
import './paper.css';

export interface PaperDrawingProps {
  shapes: readonly PaperShape[];
  /** Drawn pixels per picture pixel. */
  scale: number;
  /** The element a finding is about: its faces are left out (the caller draws it from the check's own outline); its lines (a guardrail's two rails, starter bars) are drawn in magenta. */
  about?: string;
}

/** The paper drawing of the building, to be drawn inside an svg whose units are the drawn picture's pixels. */
export function PaperDrawing({ shapes, scale, about }: PaperDrawingProps) {
  const hid = useHatchId('brick');
  const one = (v: number): string => (Math.round(v * scale * 10) / 10).toString();
  const shown = shapes.filter((s) => !(s.faces.length > 0 && s.id === about));
  const hasWall = shown.some((s) => s.kind === 'wall' && s.faces.length > 0);
  return (
    <g className="pd">
      {hasWall ? (
        <defs>
          <HatchPattern kind="brick" id={hid} />
        </defs>
      ) : null}
      {shown.map((s) =>
        s.faces.length > 0 ? (
          <g key={s.id} className={s.kind === 'wall' ? 'pl is-wall' : 'pl'} data-id={s.id}>
            {s.faces.map((f, i) => (
              <polygon key={i} points={f.map((p) => `${one(p[0])},${one(p[1])}`).join(' ')} style={s.kind === 'wall' ? { fill: hatchFill(hid) } : undefined} />
            ))}
          </g>
        ) : (
          <g key={s.id} className={s.id === about ? 'pl thin is-m' : 'pl thin'} data-id={s.id}>
            {s.lines.map((l, i) => (
              <line key={i} x1={one(l[0][0])} y1={one(l[0][1])} x2={one(l[1][0])} y2={one(l[1][1])} />
            ))}
          </g>
        ),
      )}
    </g>
  );
}
