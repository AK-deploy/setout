/** The window of one finding's pair of pictures in the stored picture: pure arithmetic, no DOM. */
import type { PicWindow, PictureSize, Pt } from './picture';

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/**
 * The window of one finding's pair of pictures (the site and the drawing side by side), cellW x h each: the hull's box, the placement
 * error either side of it and the ring's own reach fit the cell with a margin kept clear, never drawn larger than 1.3 and never smaller
 * than the cell fills. The ring keeps clear of the paper tab on the upper left corner by the shorter move (right, or down). `errorPx` is the placement
 * error in picture pixels (0 for a virtual check). The same inputs give the same window, so the two pictures register.
 */
export function pairWindow(
  picture: PictureSize,
  hull: readonly Pt[],
  cellW: number,
  h: number,
  errorPx: number,
  tab: { w: number; h: number },
): PicWindow {
  const xs = hull.map((p) => p[0] * picture.width);
  const ys = hull.map((p) => p[1] * picture.height);
  const bx0 = Math.min(...xs);
  const bx1 = Math.max(...xs);
  const by0 = Math.min(...ys);
  const by1 = Math.max(...ys);
  const reach = 7;
  const clear = h < 140 ? 8 : 14;
  const s = Math.max(
    cellW / picture.width,
    h / picture.height,
    Math.min((cellW - 2 * (reach + clear)) / (bx1 - bx0 + 2 * errorPx), (h - 2 * (reach + clear)) / (by1 - by0 + 2 * errorPx), 1.3),
  );
  const imgW = picture.width * s;
  const imgH = picture.height * s;
  const E = errorPx === 0 ? 2 : Math.max(3, errorPx * s);
  let x0 = ((bx0 + bx1) / 2) * s - cellW / 2;
  let y0 = ((by0 + by1) / 2) * s - h / 2;
  const L = bx0 * s - E - reach - x0;
  const R = bx1 * s + E + reach - x0;
  const T = by0 * s - E - reach - y0;
  const B = by1 * s + E + reach - y0;
  if (L < tab.w + 4 && T < tab.h + 4) {
    const dx = tab.w + 4 - L;
    const dy = tab.h + 4 - T;
    if (dx <= dy && R + dx <= cellW - 4) x0 -= dx;
    else if (B + dy <= h - 4) y0 -= dy;
    else x0 -= dx;
  }
  return { imgW, imgH, left: Math.round(clamp(x0, 0, imgW - cellW)), top: Math.round(clamp(y0, 0, imgH - h)), w: cellW, height: h };
}
