import './draw.css';
import './rings.css';

const ARM = 14;
const R = 9;

/** The red target, drawn inside a PictureFrame's SVG: a circle of radius 9 and a cross of 28 px centred on `at`, red pen 3 px in a paper casing of 7 px. */
export function AimMark({ at }: { at: { x: number; y: number }; imgW: number; imgH: number }) {
  const r = (v: number): number => Math.round(v * 10) / 10;
  const d = `M${r(at.x - ARM)} ${r(at.y)}H${r(at.x + ARM)}M${r(at.x)} ${r(at.y - ARM)}V${r(at.y + ARM)}`;
  return (
    <g aria-hidden="true" className="pu-aim">
      <circle className="aim-case" cx={r(at.x)} cy={r(at.y)} r={R} />
      <path className="aim-case" d={d} />
      <circle className="aim-pen" cx={r(at.x)} cy={r(at.y)} r={R} />
      <path className="aim-pen" d={d} />
    </g>
  );
}
