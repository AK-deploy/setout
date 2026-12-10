import { useId, type CSSProperties } from 'react';
import type { CheckRun } from '../../../../shared/api';
import { hullPoints, type PicWindow } from './picture';
import { perMetre, ringGrowPx, ringStrokes } from './rings';
import { scaleOfRun } from './run';
import './draw.css';

const r1 = (v: number): number => Math.round(v * 10) / 10;

/** The ring closes once (M10): from 200 ms for 380 ms, so on both pictures of the pair it ends at 580 ms. */
const CLOSE_STYLE = { '--d': '200ms', '--t': '380ms' } as CSSProperties;

/**
 * The ring of one outline, white in ink, standing off the outline by the placement error. A finding that cannot be judged has its ring
 * broken, on both pictures. Drawn inside an SVG whose viewBox is the window; with `animate` the ring closes once (or, broken, is uncovered along its line).
 */
export function EvidenceRing({ run, n, win, animate }: { run: CheckRun; n: number; win: PicWindow; animate?: boolean }) {
  const uid = useId().replace(/[^A-Za-z0-9]/g, '');
  const mark = run.marks.find((m) => m.n === n);
  if (!mark) return null;
  const scale = scaleOfRun(run);
  const errorPx = scale?.errorCm !== undefined ? (scale.errorCm / 100) * perMetre(scale, run.width, win.imgW) : undefined;
  const s = ringStrokes(ringGrowPx(run.source, errorPx));
  const points = hullPoints(mark.hull, win.imgW, win.imgH);
  const id = `${uid}e${n}`;
  const cannot = run.findings.find((f) => f.n === n)?.status === 'cannot_judge';
  const a = animate ? ({ className: 'a-wipe-r', style: CLOSE_STYLE } as const) : undefined;
  const d = animate ? ({ className: 'a-draw', style: CLOSE_STYLE } as const) : undefined;
  const more = (base: string, extra: { className: string; style: CSSProperties } | undefined): string => (extra ? `${base} ${extra.className}` : base);
  const ink = cannot ? ({ strokeDasharray: '16 10' } as const) : { ...(animate ? { pathLength: 1 } : {}) };
  const paper = cannot ? ({ strokeDasharray: '12 14', strokeDashoffset: -2 } as const) : { ...(animate ? { pathLength: 1 } : {}) };
  const fx = cannot ? a : d;
  return (
    <g className={cannot ? 'ring cj' : 'ring'} mask={`url(#${id})`}>
      <defs>
        <mask id={id} maskUnits="userSpaceOnUse" x={0} y={0} width={win.imgW} height={win.imgH}>
          <rect width={win.imgW} height={win.imgH} fill="white" />
          <polygon points={points} fill="black" stroke="black" strokeLinejoin="round" strokeWidth={r1(s.mask)} />
        </mask>
      </defs>
      <polygon className={more('pu-ring pu-ink', fx)} points={points} strokeWidth={r1(s.inkOuter)} {...ink} {...(fx ? { style: fx.style } : {})} />
      <polygon className={more('pu-ring pu-paper', fx)} points={points} strokeWidth={r1(s.paper)} {...paper} {...(fx ? { style: fx.style } : {})} />
      <polygon className={more('pu-ring pu-ink', fx)} points={points} strokeWidth={r1(s.inkInner)} {...ink} {...(fx ? { style: fx.style } : {})} />
    </g>
  );
}
