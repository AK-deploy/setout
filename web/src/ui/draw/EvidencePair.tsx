import { useLayoutEffect, useRef, useState } from 'react';
import type { CheckRun } from '../../../../shared/api';
import type { Project } from '../../../../shared/types';
import { WORDS } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { pairWindow } from './evidence';
import { EvidenceDrawing } from './EvidenceDrawing';
import { EvidenceRing } from './EvidenceRing';
import { PictureFrame } from './PictureFrame';
import { perMetre } from './rings';
import { scaleOfRun } from './run';
import { useRunImage } from './useRunImage';
import './draw.css';
import './evidence.css';

export interface EvidencePairProps {
  run: CheckRun;
  /** The number of the finding: its mark gives the hull the ring follows. */
  n: number;
  /** What the finding is about, as the page names it ("Column B3"). */
  what: string;
  /** The height of each picture in pixels; 150 when absent. */
  height?: number;
  /** The project of the check: with it the drawing half is drawn in ink lines from the photograph's camera. Without it (callers not yet changed) the stored design picture is shown. */
  project?: Pick<Project, 'elements' | 'levels'>;
  /** The ring closes once on both pictures (M10). */
  animate?: boolean;
}

/**
 * The evidence of one finding: the site and the drawing side by side at one registration, edge to edge, the ring on both,
 * each named by a paper tab on its upper left corner. There is no switch: both are always shown.
 */
export function EvidencePair({ run, n, what, height = 150, project, animate }: EvidencePairProps) {
  const { w } = useT();
  const photo = useRunImage(run.images.photo);
  const design = useRunImage(project ? undefined : run.images.design);
  const cell = useRef<HTMLDivElement>(null);
  const tabRef = useRef<HTMLSpanElement>(null);
  const [cellW, setCellW] = useState<number>();
  const [tab, setTab] = useState<{ w: number; h: number }>();
  const mark = run.marks.find((m) => m.n === n);
  const failed = photo.state === 'failed' ? photo : !project && design.state === 'failed' ? design : undefined;
  const shown = mark !== undefined && failed === undefined;
  const siteTab = w(run.source === 'virtual' ? WORDS.simSite : WORDS.site);

  useLayoutEffect(() => {
    const el = cell.current;
    const tabEl = tabRef.current;
    if (!el || !tabEl) return;
    const measure = (): void => {
      setCellW(el.clientWidth);
      setTab({ w: tabEl.offsetWidth, h: tabEl.offsetHeight });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    ro.observe(tabEl);
    return () => ro.disconnect();
  }, [shown, siteTab]);

  if (!mark) return null;
  if (failed) return <PictureFrame src={undefined} picture={{ width: run.width, height: run.height }} alt="" failed={failed.message} />;

  const scale = scaleOfRun(run);
  const errorPx =
    run.source !== 'virtual' && scale?.errorCm !== undefined ? (scale.errorCm / 100) * perMetre(scale, run.width, run.width) : 0;
  const win = cellW && tab ? pairWindow({ width: run.width, height: run.height }, mark.hull, cellW, height, errorPx, tab) : undefined;
  const busy = photo.state !== 'ready' || (!project && design.state !== 'ready');
  const place = win
    ? { left: -win.left, top: -win.top }
    : { visibility: 'hidden' as const };
  const sized = win ? { width: win.imgW, height: win.imgH } : {};
  const cells = [
    { key: 'site', image: photo, tabWord: siteTab, alt: w(run.source === 'virtual' ? WORDS.evAltSimSite : WORDS.evAltSite, { what }) },
    { key: 'drawing', image: design, tabWord: w(WORDS.drawing), alt: w(WORDS.evAltDrawing, { what }) },
  ] as const;

  return (
    <div className="pair evs" role="group" aria-label={w(WORDS.evGroup)}>
      {cells.map(({ key, image, tabWord, alt }, i) => (
        <div key={key} ref={i === 0 ? cell : undefined} className="ev" style={{ height }} {...(busy ? { 'aria-busy': true } : {})}>
          {project && key === 'drawing' ? (
            win && photo.state === 'ready' ? <EvidenceDrawing run={run} n={n} project={project} win={win} alt={alt} {...(animate ? { animate: true } : {})} /> : null
          ) : (
            <>
              {image.state === 'ready' && <img src={image.url} alt={alt} {...sized} style={{ ...sized, ...place }} />}
              {win && !busy && (
                <svg viewBox={`${win.left} ${win.top} ${win.w} ${win.height}`} width={win.w} height={win.height} aria-hidden="true">
                  <EvidenceRing run={run} n={n} win={win} {...(animate ? { animate: true } : {})} />
                </svg>
              )}
            </>
          )}
          <span ref={i === 0 ? tabRef : undefined} className="ev-tab">
            {tabWord}
          </span>
        </div>
      ))}
    </div>
  );
}
