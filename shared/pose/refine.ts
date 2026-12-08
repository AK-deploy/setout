import type { Pt } from './pose.js';

/**
 * Sharper anchor points from a decoded QR code.
 *
 * A decoder reports the code's corners to about half a pixel, and from a code 80 px wide that
 * tilts the solved camera enough to put the far end of a building tens of pixels out. The
 * code's three finder patterns and its alignment pattern each have a dark centre on a white
 * ring. The centroid of that dark centre can be found to about a tenth of a pixel, and where
 * each centre sits on the printed code is known exactly, so those four points pose the camera
 * far better than the corners do.
 */

export interface QrPatterns {
  topLeft: Pt;
  topRight: Pt;
  bottomLeft: Pt;
  /** Missing on the smallest codes, and when the decoder could not find it. */
  alignment?: Pt | undefined;
  /** Modules along one side: 17 + 4 × version. */
  modules: number;
}

/** A point on the printed code, in metres in the code's own frame, with where it is in the picture. */
export interface Correspondence {
  model: [number, number];
  image: Pt;
}

/** Brightness of a pixel, 0 to 255, from RGBA bytes. */
function grey(pixels: Uint8ClampedArray | Uint8Array, width: number, x: number, y: number): number {
  const i = (y * width + x) * 4;
  return ((pixels[i] ?? 0) * 77 + (pixels[i + 1] ?? 0) * 150 + (pixels[i + 2] ?? 0) * 29) >> 8;
}

/**
 * The centroid of the dark blob that contains a point. The blob is grown from the point over
 * connected dark pixels, so the white ring round a pattern's centre fences it in and nothing
 * outside the ring can pull the answer. Pixels on the blob's edge count by how dark they are,
 * which is what places the centroid between pixels. `radius` bounds the search, in pixels.
 * Undefined when there is no clear dark blob on a light ground there.
 */
export function darkCentroid(pixels: Uint8ClampedArray | Uint8Array, width: number, height: number, start: Pt, radius: number): Pt | undefined {
  const x0 = Math.max(0, Math.floor(start[0] - radius));
  const x1 = Math.min(width - 1, Math.ceil(start[0] + radius));
  const y0 = Math.max(0, Math.floor(start[1] - radius));
  const y1 = Math.min(height - 1, Math.ceil(start[1] + radius));
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  if (w < 3 || h < 3) return undefined;
  let lo = 255;
  let hi = 0;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const g = grey(pixels, width, x, y);
      if (g < lo) lo = g;
      if (g > hi) hi = g;
    }
  }
  if (hi - lo < 40) return undefined;
  const mid = (lo + hi) / 2;
  const dark = (x: number, y: number) => grey(pixels, width, x, y) < mid;

  // Start from the darkest pixel next to the given point: the point itself may sit on an edge.
  let sx = Math.min(x1, Math.max(x0, Math.round(start[0] - 0.5)));
  let sy = Math.min(y1, Math.max(y0, Math.round(start[1] - 0.5)));
  let darkest = grey(pixels, width, sx, sy);
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const x = sx + dx;
      const y = sy + dy;
      if (x < x0 || x > x1 || y < y0 || y > y1) continue;
      const g = grey(pixels, width, x, y);
      if (g < darkest) {
        darkest = g;
        sx = x;
        sy = y;
      }
    }
  }
  if (darkest >= mid) return undefined;

  const inBlob = new Uint8Array(w * h);
  const stack = [sx, sy];
  inBlob[(sy - y0) * w + (sx - x0)] = 1;
  let touchesBorder = false;
  while (stack.length > 0) {
    const y = stack.pop() as number;
    const x = stack.pop() as number;
    if (x === x0 || x === x1 || y === y0 || y === y1) touchesBorder = true;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < x0 || nx > x1 || ny < y0 || ny > y1) continue;
      const i = (ny - y0) * w + (nx - x0);
      if (inBlob[i] || !dark(nx, ny)) continue;
      inBlob[i] = 1;
      stack.push(nx, ny);
    }
  }
  // A blob that runs out of the window is not a pattern's centre fenced by its white ring.
  if (touchesBorder) return undefined;

  // Sum over the blob and the one-pixel rim round it, each pixel weighted by how dark it is.
  let sum = 0;
  let cx = 0;
  let cy = 0;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      let near = false;
      for (let dy = -1; dy <= 1 && !near; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= x0 && nx <= x1 && ny >= y0 && ny <= y1 && inBlob[(ny - y0) * w + (nx - x0)]) {
            near = true;
            break;
          }
        }
      }
      if (!near) continue;
      const weight = Math.min(1, Math.max(0, (hi - grey(pixels, width, x, y)) / (hi - lo)));
      sum += weight;
      cx += weight * (x + 0.5);
      cy += weight * (y + 0.5);
    }
  }
  return sum > 0 ? [cx / sum, cy / sum] : undefined;
}

/**
 * The four pattern centres, refined, each paired with its place on a printed code of side
 * `size` metres. Undefined when the code has no alignment pattern or a centre cannot be
 * refined: the caller then falls back to the decoder's corners.
 */
export function refinePatterns(pixels: Uint8ClampedArray | Uint8Array, width: number, height: number, patterns: QrPatterns, size: number): Correspondence[] | undefined {
  const { topLeft, topRight, bottomLeft, alignment, modules: n } = patterns;
  if (!alignment || n < 25) return undefined;
  // Finder centres are n − 7 modules apart; that gives the size of one module in pixels.
  const module = (Math.hypot(topRight[0] - topLeft[0], topRight[1] - topLeft[1]) + Math.hypot(bottomLeft[0] - topLeft[0], bottomLeft[1] - topLeft[1])) / (2 * (n - 7));
  if (!(module >= 1.6)) return undefined;
  // A finder's dark centre is 3 modules across inside a white ring that ends 2.5 modules out;
  // an alignment pattern's is 1 module inside a ring that ends 1.5 out. Each search window
  // reaches into the white ring and stops short of the dark one beyond it.
  const at = (mx: number, my: number): [number, number] => [(mx / n - 0.5) * size, (0.5 - my / n) * size];
  const wanted: [Pt, number, [number, number]][] = [
    [topLeft, 2.2 * module, at(3.5, 3.5)],
    [topRight, 2.2 * module, at(n - 3.5, 3.5)],
    [bottomLeft, 2.2 * module, at(3.5, n - 3.5)],
    [alignment, 1.25 * module, at(n - 6.5, n - 6.5)],
  ];
  const out: Correspondence[] = [];
  for (const [start, radius, model] of wanted) {
    const image = darkCentroid(pixels, width, height, start, radius);
    if (!image) return undefined;
    out.push({ model, image });
  }
  return out;
}
