import { useId } from 'react';
import type { CheckRun } from '../../../../shared/api';
import { hullPoints, type PicWindow } from './picture';
import { perMetre, ringGrowPx, ringStrokes } from './rings';
import { scaleOfRun } from './run';
import './draw.css';

const r1 = (v: number): number => Math.round(v * 10) / 10;

/** The ring of one outline, white in ink, standing off the outline by the placement error. Drawn inside an SVG whose viewBox is the window. */
export function EvidenceRing({ run, n, win }: { run: CheckRun; n: number; win: PicWindow }) {
  const uid = useId().replace(/[^A-Za-z0-9]/g, '');
  const mark = run.marks.find((m) => m.n === n);
  if (!mark) return null;
  const scale = scaleOfRun(run);
  const errorPx = scale?.errorCm !== undefined ? (scale.errorCm / 100) * perMetre(scale, run.width, win.imgW) : undefined;
  const s = ringStrokes(ringGrowPx(run.source, errorPx));
  const points = hullPoints(mark.hull, win.imgW, win.imgH);
  const id = `${uid}e${n}`;
  return (
    <g mask={`url(#${id})`}>
      <defs>
        <mask id={id} maskUnits="userSpaceOnUse" x={0} y={0} width={win.imgW} height={win.imgH}>
          <rect width={win.imgW} height={win.imgH} fill="white" />
          <polygon points={points} fill="black" stroke="black" strokeLinejoin="round" strokeWidth={r1(s.mask)} />
        </mask>
      </defs>
      <polygon className="pu-ring pu-ink" points={points} strokeWidth={r1(s.inkOuter)} />
      <polygon className="pu-ring pu-paper" points={points} strokeWidth={r1(s.paper)} />
      <polygon className="pu-ring pu-ink" points={points} strokeWidth={r1(s.inkInner)} />
    </g>
  );
}
