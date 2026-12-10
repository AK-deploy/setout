import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { cropWindow, type Box4, type PicWindow, type PictureSize, type Pt } from './picture';
import './draw.css';

export interface PictureFrameProps {
  /** The picture's URL (an object URL from useRunImage); undefined while it loads. */
  src: string | undefined;
  /** The stored picture's own pixels. */
  picture: PictureSize;
  alt: string;
  /** Hulls, in fractions of the picture, the window is cut around. */
  focus?: readonly Pt[][];
  /** A number of pixels; 'css' reads the height the stylesheet gives the frame; absent shows the whole height. */
  maxH?: number | 'css';
  minWidthShare?: number;
  /** The least height of the picture as drawn, in pixels: a lower picture is drawn larger and the window shows less of its width. */
  minH?: number;
  /** The largest fraction of the picture's height the window may reach (the QR sheet lies below it). */
  bottom?: number;
  /** The frame's width in pixels; when absent it is measured and followed. */
  width?: number;
  /** The sentence of a failed load, in the page's language. The frame then shows it and no picture. */
  failed?: string;
  className?: string;
  /** Print the photograph grey: the drawing lies over it. */
  grey?: boolean;
  /** Page parts laid over the picture, as HTML. */
  over?: ReactNode;
  /** SVG drawn over the picture in the picture's own pixels, with the boxes of the parts marked data-avoid. */
  children?: (win: PicWindow & { avoid: Box4[] }) => ReactNode;
}

const sameBoxes = (a: Box4[], b: Box4[]): boolean => a.length === b.length && a.every((x, i) => x.every((v, j) => v === b[i]![j]));

/** A stored picture in a window, with an SVG over it in the picture's coordinates. No object-fit: every pixel's place is known. */
export function PictureFrame({ src, picture, alt, focus, maxH, minWidthShare, minH, bottom, width, failed, className, grey, over, children }: PictureFrameProps) {
  const host = useRef<HTMLDivElement>(null);
  const [measured, setMeasured] = useState<number>();
  const [cssH, setCssH] = useState<number>();
  const [avoid, setAvoid] = useState<Box4[]>([]);
  const frameW = width ?? measured;
  const cls = ['pic', 'draw-frame', failed !== undefined ? 'pic--failed' : '', className ?? ''].filter(Boolean).join(' ');

  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    if (maxH === 'css' && cssH === undefined) setCssH(parseFloat(getComputedStyle(el).height));
    if (width !== undefined) return;
    setMeasured(el.clientWidth);
    const ro = new ResizeObserver(() => setMeasured(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, [width, maxH, cssH]);

  const win =
    frameW && frameW > 0 && failed === undefined && (maxH !== 'css' || cssH !== undefined)
      ? cropWindow(picture, frameW, maxH === 'css' ? cssH : maxH, (focus ?? []).flat(), { ...(minWidthShare === undefined ? {} : { minWidthShare }), ...(minH === undefined ? {} : { minH }), ...(bottom === undefined ? {} : { bottom }) })
      : undefined;

  useLayoutEffect(() => {
    const el = host.current;
    if (!el || !win) return;
    const origin = el.getBoundingClientRect();
    const next: Box4[] = [...el.querySelectorAll('[data-avoid]')].map((n) => {
      const r = n.getBoundingClientRect();
      return [r.left - origin.left + win.left, r.top - origin.top + win.top, r.right - origin.left + win.left, r.bottom - origin.top + win.top];
    });
    setAvoid((prev) => (sameBoxes(prev, next) ? prev : next));
  });

  if (failed !== undefined)
    return (
      <div ref={host} className={cls}>
        <p lang="en">{failed}</p>
      </div>
    );

  if (!win) return <div ref={host} className={cls} />;

  return (
    <div ref={host} className={`${cls} pic--sized`} style={{ height: win.height }} {...(src === undefined ? { 'aria-busy': true } : {})}>
      {src !== undefined && (
        <img src={src} alt={alt} {...(grey ? { className: 'is-grey pu-grey' } : {})} width={win.imgW} height={win.imgH} style={{ width: win.imgW, height: win.imgH, left: -win.left, top: -win.top }} />
      )}
      {src !== undefined && (
        <svg viewBox={`${win.left} ${win.top} ${win.w} ${win.height}`} width={win.w} height={win.height}>
          {children?.({ ...win, avoid })}
        </svg>
      )}
      {over}
    </div>
  );
}
