import { useMemo } from 'react';
import type { CheckRun } from '../../../../shared/api';
import type { Project } from '../../../../shared/types';
import { viewCamera } from './camera';
import { EvidenceRing } from './EvidenceRing';
import { paperShapes } from './paper';
import { PaperDrawing } from './PaperDrawing';
import { hullPoints, type PicWindow } from './picture';
import './paper.css';

export interface EvidenceDrawingProps {
  run: CheckRun;
  n: number;
  project: Pick<Project, 'elements' | 'levels'>;
  win: PicWindow;
  /** The text alternative of the picture. */
  alt: string;
  /** The ring closes once (M10). */
  animate?: boolean;
}

/**
 * The drawing half of a finding's pair: the paper drawing of the building from the photograph's camera, the element of the finding in
 * magenta (a member from the check's own outline, a guardrail or starter bars as their own lines) and the ring on it. When the camera
 * cannot be worked out nothing stands in for the lines that cannot be placed: the element and the ring on paper.
 */
export function EvidenceDrawing({ run, n, project, win, alt, animate }: EvidenceDrawingProps) {
  const mark = run.marks.find((m) => m.n === n);
  const found = useMemo(() => viewCamera(run, project.elements), [run, project.elements]);
  const shapes = useMemo(
    () => (found.ok ? paperShapes(project.elements, project.levels, found.camera) : []),
    [found, project.elements, project.levels],
  );
  if (!mark) return null;
  const own = found.ok ? shapes.find((s) => s.id === mark.elementId) : undefined;
  const drawn = own !== undefined && own.lines.length > 0;
  return (
    <svg viewBox={`${win.left} ${win.top} ${win.w} ${win.height}`} width={win.w} height={win.height} role="img" aria-label={alt}>
      <rect className="pd-ground" x={0} y={0} width={win.imgW} height={win.imgH} />
      {found.ok ? <PaperDrawing shapes={shapes} scale={win.imgW / run.width} about={mark.elementId} /> : null}
      {drawn ? null : <polygon className="pd-m" points={hullPoints(mark.hull, win.imgW, win.imgH)} />}
      <EvidenceRing run={run} n={n} win={win} {...(animate ? { animate: true } : {})} />
    </svg>
  );
}
