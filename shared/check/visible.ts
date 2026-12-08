import type { Box } from '../findings.js';

/** What the ID pass saw of one element. */
export interface Seen {
  /** 1-based index of the element in the list the ID materials were made from. */
  index: number;
  pixels: number;
  /** Share of the picture it covers. */
  area: number;
  /** Bounding box of its visible pixels, as fractions of the picture. */
  box: Box;
  /** A point that lies on the element, as fractions of the picture: where its number goes. */
  at: [number, number];
  /**
   * Pixels the element would cover with nothing in front of it. `pixels / whole` is how much
   * of it can be seen. Left out when the renderer did not measure it.
   */
  whole?: number;
}

/**
 * Read an ID buffer (RGBA bytes, rows bottom-up as WebGL returns them) into what is visible.
 * Each element was drawn in a colour that encodes its index: red is the low byte, green the high.
 */
export function readIds(pixels: Uint8Array, width: number, height: number): Map<number, Seen> {
  interface Acc {
    n: number;
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    sx: number;
    sy: number;
  }
  const acc = new Map<number, Acc>();
  for (let row = 0; row < height; row++) {
    const y = height - 1 - row;
    for (let x = 0; x < width; x++) {
      const i = (row * width + x) * 4;
      const id = (pixels[i] ?? 0) | ((pixels[i + 1] ?? 0) << 8);
      if (id === 0) continue;
      let a = acc.get(id);
      if (!a) {
        a = { n: 0, x0: x, y0: y, x1: x, y1: y, sx: 0, sy: 0 };
        acc.set(id, a);
      }
      a.n++;
      a.sx += x;
      a.sy += y;
      if (x < a.x0) a.x0 = x;
      if (x > a.x1) a.x1 = x;
      if (y < a.y0) a.y0 = y;
      if (y > a.y1) a.y1 = y;
    }
  }

  // The centroid of a bent or split shape can fall off it; use the element's own pixel nearest to it.
  const want = new Map<number, { cx: number; cy: number; best: number; x: number; y: number }>();
  for (const [id, a] of acc) want.set(id, { cx: a.sx / a.n, cy: a.sy / a.n, best: Number.POSITIVE_INFINITY, x: a.x0, y: a.y0 });
  for (let row = 0; row < height; row++) {
    const y = height - 1 - row;
    for (let x = 0; x < width; x++) {
      const i = (row * width + x) * 4;
      const id = (pixels[i] ?? 0) | ((pixels[i + 1] ?? 0) << 8);
      if (id === 0) continue;
      const w = want.get(id);
      if (!w) continue;
      const d = (x - w.cx) ** 2 + (y - w.cy) ** 2;
      if (d < w.best) {
        w.best = d;
        w.x = x;
        w.y = y;
      }
    }
  }

  const out = new Map<number, Seen>();
  const total = width * height;
  for (const [id, a] of acc) {
    const w = want.get(id);
    out.set(id, {
      index: id,
      pixels: a.n,
      area: a.n / total,
      box: [a.x0 / width, a.y0 / height, (a.x1 + 1) / width, (a.y1 + 1) / height],
      at: [((w?.x ?? a.x0) + 0.5) / width, ((w?.y ?? a.y0) + 0.5) / height],
    });
  }
  return out;
}
