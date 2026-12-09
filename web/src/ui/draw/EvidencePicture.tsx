import { useLayoutEffect, useRef, useState } from 'react';
import type { CheckRun } from '../../../../shared/api';
import { useT } from '../../lib/i18n';
import { evidenceWindow } from './evidence';
import { EvidenceRing } from './EvidenceRing';
import { PictureFrame } from './PictureFrame';
import { useRunImage } from './useRunImage';
import './draw.css';

export type EvidenceState = 'site' | 'drawing';

export interface EvidencePictureProps {
  run: CheckRun;
  /** The number of the finding: its mark gives the box and the outline. */
  n: number;
  which: EvidenceState;
  /** What the finding is about, as the page names it ("Column B3"). */
  what: string;
}

/**
 * One finding's close-up, cut in the browser from the two stored pictures at one registration, with the ring.
 * Sized from its own width and the height the page gives it; both pictures are mounted, one shown.
 */
export function EvidencePicture({ run, n, which, what }: EvidencePictureProps) {
  const { t } = useT();
  const photo = useRunImage(run.images.photo);
  const design = useRunImage(run.images.design);
  const host = useRef<HTMLDivElement>(null);
  const [frameW, setFrameW] = useState<number>();
  const [cssH, setCssH] = useState<number>();
  const mark = run.marks.find((m) => m.n === n);
  const failed = photo.state === 'failed' ? photo : design.state === 'failed' ? design : undefined;

  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    if (cssH === undefined) setCssH(parseFloat(getComputedStyle(el).height));
    setFrameW(el.clientWidth);
    const ro = new ResizeObserver(() => setFrameW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, [cssH, failed === undefined]);

  if (failed)
    return <PictureFrame src={undefined} picture={{ width: run.width, height: run.height }} alt="" failed={failed.message} />;

  const win = mark && frameW && cssH ? evidenceWindow({ width: run.width, height: run.height }, mark.box, frameW, Math.min(frameW, cssH)) : undefined;
  const busy = photo.state !== 'ready' || design.state !== 'ready';
  const siteAlt = t(`The site around ${what}, with the ring where the drawing puts it.`, `${what} के आसपास की साइट, घेरा वहाँ है जहाँ ड्रॉइंग इसे रखती है।`);
  const drawingAlt = t('The drawing from the same spot.', 'उसी जगह से ड्रॉइंग।');
  const place = win ? { width: win.imgW, height: win.imgH, left: -win.left, top: -win.top } : undefined;

  return (
    <div ref={host} className="pic pic--sized draw-evidence" style={win ? { height: win.height } : undefined} {...(busy ? { 'aria-busy': true } : {})}>
      {win && photo.state === 'ready' && (
        <img src={photo.url} alt={siteAlt} {...(which === 'site' ? {} : { hidden: true })} width={win.imgW} height={win.imgH} style={place} />
      )}
      {win && design.state === 'ready' && (
        <img src={design.url} alt={drawingAlt} {...(which === 'drawing' ? {} : { hidden: true })} width={win.imgW} height={win.imgH} style={place} />
      )}
      {win && !busy && (
        <svg viewBox={`${win.left} ${win.top} ${win.w} ${win.height}`} width={win.w} height={win.height} aria-hidden="true">
          <EvidenceRing run={run} n={n} win={win} />
        </svg>
      )}
    </div>
  );
}
