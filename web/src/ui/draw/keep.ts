import { useLayoutEffect, useRef, type RefObject } from 'react';
import './keep.css';

/** Drawing units per screen pixel of an svg shown in a box (`slice` is the picture-fills-the-box case). */
export function keepScale(
  viewBox: { width: number; height: number },
  box: { width: number; height: number },
  slice = false,
): number {
  if (box.width === 0 || box.height === 0) return 1;
  const sx = viewBox.width / box.width;
  const sy = viewBox.height / box.height;
  return slice ? Math.min(sx, sy) : Math.max(sx, sy);
}

/**
 * A ref for an `<svg>`: it sets `--k` (drawing units per screen pixel) on the element and keeps it current.
 * A group `<g transform="translate(x y)"><g className="fix">...</g></g>` inside is then drawn at one screen pixel per unit.
 */
export function useKeepScale<T extends SVGSVGElement>(slice = false): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const apply = () => {
      const vb = el.viewBox.baseVal;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--k', String(keepScale(vb, r, slice)));
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => ro.disconnect();
  }, [slice]);
  return ref;
}
