import './draw.css';

const ARM = 14;

/** The aim cross, drawn inside a PictureFrame's SVG: two ink strokes of 3 px crossing at `at`, each 28 px long, in a paper casing of 6 px. */
export function AimMark({ at }: { at: { x: number; y: number }; imgW: number; imgH: number }) {
  const r = (v: number): number => Math.round(v * 10) / 10;
  const d = `M${r(at.x - ARM)} ${r(at.y)}H${r(at.x + ARM)}M${r(at.x)} ${r(at.y - ARM)}V${r(at.y + ARM)}`;
  return (
    <g aria-hidden="true" className="pu-aim">
      <path className="pu-paper" d={d} fill="none" strokeWidth={6} strokeLinecap="round" />
      <path className="pu-ink" d={d} fill="none" strokeWidth={3} strokeLinecap="round" />
    </g>
  );
}
