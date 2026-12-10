import { useLayoutEffect, useRef, type RefObject } from 'react';

/** Picture pixels per screen pixel of an SVG laid over a picture. `slice` is true when the SVG covers its box (preserveAspectRatio ends in slice): then the smaller ratio is the scale, else the larger. Undefined while the box has no width. */
export function kOf(
  viewBox: { width: number; height: number },
  box: { width: number; height: number },
  slice: boolean,
): number | undefined {
  if (!(box.width > 0) || !(box.height > 0) || !(viewBox.width > 0)) return undefined;
  const sx = viewBox.width / box.width;
  const sy = viewBox.height / box.height;
  return slice ? Math.min(sx, sy) : Math.max(sx, sy);
}

/**
 * Sets `--k` (picture pixels per screen pixel) on an SVG and keeps it current.
 * Put the ref on the `svg` that carries the marks (class `over` when it lies over a picture, `keep`
 * when it is a drawing whose lettering must stay 16 px). Inside it, a group with the class `fix` is
 * drawn at screen size, and the ring, hull and casing strokes of system.css multiply by `--k` themselves.
 */
export function useK<T extends SVGSVGElement = SVGSVGElement>(): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const set = (): void => {
      const slice = /slice/.test(el.getAttribute('preserveAspectRatio') ?? '');
      const k = kOf(el.viewBox.baseVal, el.getBoundingClientRect(), slice);
      if (typeof k === 'number') el.style.setProperty('--k', String(k));
    };
    set();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(set);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return ref;
}
