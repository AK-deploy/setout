import { useId, useLayoutEffect, useRef, useState } from 'react';
import type { CheckRun } from '../../../../shared/api';
import { WORDS } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { evidenceWindow } from './evidence';
import { PictureFrame } from './PictureFrame';
import { hullPoints, type PicWindow } from './picture';
import { perMetre, ringGrowPx, ringStrokes } from './rings';
import { scaleOfRun } from './run';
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
  /** The side of a square crop in pixels (the wide layout). Absent: the phone's picture, as wide as its parent. */
  size?: number;
}

const r1 = (v: number): number => Math.round(v * 10) / 10;

/** The ring of one outline, white in ink, standing off the outline by the placement error. Drawn inside an SVG whose viewBox is the window. */
function EvidenceRing({ run, n, win }: { run: CheckRun; n: number; win: PicWindow }) {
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

/** The phone's picture: sized from its own width and the height the page gives it, both pictures mounted, one shown. */
function PhoneEvidence({ run, n, which, what }: Omit<EvidencePictureProps, 'size'>) {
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

/** One square crop of the wide layout: the picture for `which`, its ring and the state's word on its corner. */
function CropEvidence({ run, n, which, what, size }: EvidencePictureProps & { size: number }) {
  const { t, w } = useT();
  const image = useRunImage(which === 'site' ? run.images.photo : run.images.design);
  const mark = run.marks.find((m) => m.n === n);
  if (image.state === 'failed')
    return <PictureFrame src={undefined} picture={{ width: run.width, height: run.height }} alt="" failed={image.message} />;
  const win = mark ? evidenceWindow({ width: run.width, height: run.height }, mark.box, size, size) : undefined;
  const alt =
    which === 'site'
      ? t(`The site around ${what}, ringed where the drawing puts it.`, `${what} के आसपास की साइट, घेरा वहाँ जहाँ ड्रॉइंग इसे रखती है।`)
      : t(`The drawing from the same spot, ${what} ringed.`, `उसी जगह से ड्रॉइंग, ${what} पर घेरा।`);
  return (
    <div className="draw-crop" style={{ width: size, height: size }} {...(image.state === 'loading' ? { 'aria-busy': true } : {})}>
      {win && image.state === 'ready' && (
        <img src={image.url} alt={alt} width={win.imgW} height={win.imgH} style={{ width: win.imgW, height: win.imgH, left: -win.left, top: -win.top }} />
      )}
      {win && image.state === 'ready' && (
        <svg viewBox={`${win.left} ${win.top} ${win.w} ${win.height}`} width={win.w} height={win.height} aria-hidden="true">
          <EvidenceRing run={run} n={n} win={win} />
        </svg>
      )}
      <span className="draw-crop-tab">{w(which === 'site' ? WORDS.site : WORDS.drawing)}</span>
    </div>
  );
}

/**
 * One finding's close-up, cut in the browser from the two stored pictures at one registration, with the ring.
 * On the phone, both pictures stand at the same size and place and the ring stays when the state changes; on the wide layout, a square crop of one.
 */
export function EvidencePicture(props: EvidencePictureProps) {
  const { size, ...rest } = props;
  return size !== undefined ? <CropEvidence {...rest} size={size} /> : <PhoneEvidence {...rest} />;
}

export interface SiteDrawingSwitchProps {
  which: EvidenceState;
  onChange: (next: EvidenceState) => void;
}

/** The two-way switch between the site and the drawing at the same registration. */
export function SiteDrawingSwitch({ which, onChange }: SiteDrawingSwitchProps) {
  const { t, w } = useT();
  return (
    <div className="switch" role="group" aria-label={t('Evidence picture', 'सबूत की तस्वीर')}>
      <button type="button" aria-pressed={which === 'site'} onClick={() => onChange('site')}>
        {w(WORDS.site)}
      </button>
      <button type="button" aria-pressed={which === 'drawing'} onClick={() => onChange('drawing')}>
        {w(WORDS.drawing)}
      </button>
    </div>
  );
}
