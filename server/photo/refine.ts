import { solve } from '../../shared/pose/linalg.js';
import { type Corners, type Pt, homography } from '../../shared/pose/pose.js';

/**
 * Sub-pixel corners of a QR code, by fitting the whole printed pattern to the photograph.
 *
 * The decoder reports the four corners from three finder patterns and one alignment pattern,
 * good to perhaps half a pixel. That is fine for reading the code and far too coarse for a
 * camera pose: seen square-on from distance d, a code of side s turns a corner error of e
 * pixels into an error of about e·(d/s)² pixels in where the building is drawn, which for a
 * 160 mm code at 1.5 m is nearly 90 times the corner error.
 *
 * So the corners are refined against everything the code offers. Its modules are read off the
 * photo once, which gives the pattern that was printed. Then the four corners are moved until
 * that pattern, drawn through them, matches the photo's brightness at every pixel of the code
 * instead of at four points. What a pixel should hold is the share of ink in the patch of
 * paper it covers, so the pattern is averaged over each pixel's footprint: the photo itself is
 * never interpolated, which would blur it differently at every pixel. Every black-white edge
 * in the code pulls on the fit, and the noise of single pixels averages out.
 *
 * What this cannot fix: paper that is not flat, lens distortion, and a code printed at a size
 * other than the one on record. Those move the true corners, not our reading of them.
 */

export interface Grey {
  width: number;
  height: number;
  /** Brightness 0 to 255, top row first. */
  data: Uint8Array;
}

export interface Refined {
  corners: Corners;
  /** How well the photo follows the printed pattern at these corners: 1 is a perfect match. */
  match: number;
  /** The farthest any corner moved from where the decoder put it, pixels. */
  moved: number;
  /** Width of the blur that fitted best, pixels: 1 for a photo as sharp as its pixels. */
  blur: number;
}

/** White paper assumed round the code, in modules: the edge of the code against it is the strongest cue. */
const QUIET = 1;
/** Blur widths tried, pixels. */
const BLURS = [1, 1.6, 2.4, 3.4, 4.6];
/** Most samples fitted. A code with more pixels than this has them averaged in blocks. */
const MAX_SAMPLES = 30_000;

type Mapping = (x: number, y: number) => Pt;

function projective(from: Pt[], to: Pt[]): Mapping | undefined {
  const h = homography(from, to);
  if (!h) return undefined;
  return (x, y) => {
    const w = h[6] * x + h[7] * y + 1;
    return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w];
  };
}

const square = (n: number): Pt[] => [
  [0, 0],
  [n, 0],
  [n, n],
  [0, n],
];

function sample(grey: Grey, u: number, v: number): number {
  // Pixel i covers [i, i + 1): its value belongs to its centre.
  const x = Math.min(grey.width - 1.001, Math.max(0, u - 0.5));
  const y = Math.min(grey.height - 1.001, Math.max(0, v - 0.5));
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const i = yi * grey.width + xi;
  const d = grey.data;
  return ((d[i] as number) * (1 - fx) + (d[i + 1] as number) * fx) * (1 - fy) + ((d[i + grey.width] as number) * (1 - fx) + (d[i + grey.width + 1] as number) * fx) * fy;
}

/** Read which modules are dark, through the decoder's corners. Undefined when the three finder patterns are not where they must be. */
function readModules(grey: Grey, n: number, toImage: Mapping): Uint8Array | undefined {
  const values = new Float64Array(n * n);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      let sum = 0;
      for (const [dx, dy] of [[0, 0], [-0.2, -0.2], [0.2, -0.2], [0.2, 0.2], [-0.2, 0.2]] as const) {
        const [u, v] = toImage(i + 0.5 + dx, j + 0.5 + dy);
        sum += sample(grey, u, v);
      }
      values[j * n + i] = sum / 5;
    }
  }
  const sorted = Float64Array.from(values).sort();
  const quarter = Math.max(1, Math.floor(sorted.length / 4));
  let low = 0;
  let high = 0;
  for (let i = 0; i < quarter; i++) {
    low += sorted[i] as number;
    high += sorted[sorted.length - 1 - i] as number;
  }
  // Ink and paper must differ by something a camera would notice.
  if (high - low < 20 * quarter) return undefined;
  const threshold = (low + high) / (2 * quarter);
  const dark = new Uint8Array(n * n);
  for (let i = 0; i < dark.length; i++) dark[i] = (values[i] as number) < threshold ? 1 : 0;

  // Every QR code has the same three 7 × 7 finder patterns; if they are not there, the corners are wrong.
  let wrong = 0;
  for (const [ox, oy] of [[0, 0], [n - 7, 0], [0, n - 7]] as const) {
    for (let j = 0; j < 7; j++) {
      for (let i = 0; i < 7; i++) {
        const ring = Math.max(Math.abs(i - 3), Math.abs(j - 3));
        const expected = ring === 2 ? 0 : 1;
        if (dark[(oy + j) * n + ox + i] !== expected) wrong++;
      }
    }
  }
  return wrong > 12 ? undefined : dark;
}

/**
 * The share of dark ink in a box of the printed pattern, for any box: the pattern's running
 * sum, read at fractional positions. Outside the code is white paper.
 */
function inkModel(dark: Uint8Array, n: number): (x0: number, y0: number, x1: number, y1: number) => number {
  const s = new Float64Array((n + 1) * (n + 1));
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      s[(j + 1) * (n + 1) + i + 1] = (dark[j * n + i] as number) + (s[j * (n + 1) + i + 1] as number) + (s[(j + 1) * (n + 1) + i] as number) - (s[j * (n + 1) + i] as number);
    }
  }
  const at = (x: number, y: number): number => {
    const cx = Math.min(n, Math.max(0, x));
    const cy = Math.min(n, Math.max(0, y));
    const i = Math.min(n - 1, Math.floor(cx));
    const j = Math.min(n - 1, Math.floor(cy));
    const fx = cx - i;
    const fy = cy - j;
    const a = j * (n + 1) + i;
    return ((s[a] as number) * (1 - fx) + (s[a + 1] as number) * fx) * (1 - fy) + ((s[a + n + 1] as number) * (1 - fx) + (s[a + n + 2] as number) * fx) * fy;
  };
  return (x0, y0, x1, y1) => (at(x1, y1) - at(x0, y1) - at(x1, y0) + at(x0, y0)) / ((x1 - x0) * (y1 - y0));
}

/**
 * Refine the decoder's corners. Returns undefined when the pattern cannot be read back or the
 * fit does not hold, in which case the decoder's own corners are all there is.
 */
export function refineCorners(grey: Grey, start: Corners, version: number): Refined | undefined {
  const n = 17 + 4 * version;
  const toImage = projective(square(n), start);
  const toModules = projective(start, square(n));
  if (!toImage || !toModules) return undefined;
  const dark = readModules(grey, n, toImage);
  if (!dark) return undefined;
  const ink = inkModel(dark, n);

  const side = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const perModule = (side(start[0], start[1]) + side(start[1], start[2]) + side(start[2], start[3]) + side(start[3], start[0])) / (4 * n);
  if (!(perModule > 1)) return undefined;

  // The pixels fitted: those of the code and a margin of white paper round it. The set is fixed
  // here, at the decoder's corners, so that every later trial is scored on the same pixels.
  const margin = (QUIET + 0.5) * perModule;
  const x0 = Math.max(0, Math.floor(Math.min(...start.map((p) => p[0])) - margin));
  const x1 = Math.min(grey.width - 1, Math.ceil(Math.max(...start.map((p) => p[0])) + margin));
  const y0 = Math.max(0, Math.floor(Math.min(...start.map((p) => p[1])) - margin));
  const y1 = Math.min(grey.height - 1, Math.ceil(Math.max(...start.map((p) => p[1])) + margin));
  // A large code has more pixels than the fit needs. They are averaged in blocks, not thinned:
  // a block still holds every edge that crosses it, where a skipped pixel would lose them.
  const block = Math.max(1, Math.ceil(Math.sqrt(((x1 - x0 + 1) * (y1 - y0 + 1)) / MAX_SAMPLES)));
  const us: number[] = [];
  const vs: number[] = [];
  const values: number[] = [];
  for (let y = y0; y + block - 1 <= y1; y += block) {
    for (let x = x0; x + block - 1 <= x1; x += block) {
      const [mx, my] = toModules(x + block / 2, y + block / 2);
      if (mx < -QUIET || mx > n + QUIET || my < -QUIET || my > n + QUIET) continue;
      let sum = 0;
      for (let dy = 0; dy < block; dy++) for (let dx = 0; dx < block; dx++) sum += grey.data[(y + dy) * grey.width + x + dx] as number;
      us.push(x + block / 2);
      vs.push(y + block / 2);
      values.push(sum / (block * block));
    }
  }
  const count = values.length;
  if (count < 400) return undefined;
  let si = 0;
  let sii = 0;
  for (const v of values) {
    si += v;
    sii += v * v;
  }
  const varI = sii - (si * si) / count;
  if (varI < 1e-6) return undefined;

  let half = 0.5 / perModule;
  const model = new Float64Array(count);
  /**
   * Residuals of the photo against the pattern drawn through these corners, after the best
   * brightness and contrast. Returns their sum of squares and how well the two agree.
   */
  const residuals = (c: number[], out: Float64Array): { cost: number; match: number } => {
    const back = projective([[c[0], c[1]], [c[2], c[3]], [c[4], c[5]], [c[6], c[7]]] as Pt[], square(n));
    if (!back) return { cost: Number.POSITIVE_INFINITY, match: 0 };
    let sm = 0;
    let smm = 0;
    let sim = 0;
    for (let i = 0; i < count; i++) {
      const [mx, my] = back(us[i] as number, vs[i] as number);
      const m = ink(mx - half, my - half, mx + half, my + half);
      model[i] = m;
      sm += m;
      smm += m * m;
      sim += (values[i] as number) * m;
    }
    const varM = smm - (sm * sm) / count;
    const gain = varM > 1e-9 ? (sim - (si * sm) / count) / varM : 0;
    const offset = (si - gain * sm) / count;
    let cost = 0;
    for (let i = 0; i < count; i++) {
      const r = (values[i] as number) - offset - gain * (model[i] as number);
      out[i] = r;
      cost += r * r;
    }
    // Ink is darker than paper, so a true match has a negative gain.
    return { cost, match: gain < 0 ? Math.sqrt(Math.max(0, 1 - cost / varI)) : 0 };
  };

  /** Levenberg–Marquardt on the eight corner coordinates. */
  const fit = (from: number[]): { c: number[]; cost: number; match: number } => {
    let c = from;
    let r = new Float64Array(count);
    let next = new Float64Array(count);
    let { cost, match } = residuals(c, r);
    const columns = Array.from({ length: 8 }, () => new Float64Array(count));
    const plus = new Float64Array(count);
    const minus = new Float64Array(count);
    const eps = 0.05;
    let lambda = 1e-3;
    for (let iteration = 0; iteration < 40; iteration++) {
      for (let p = 0; p < 8; p++) {
        const up = [...c];
        const down = [...c];
        up[p] = (up[p] as number) + eps;
        down[p] = (down[p] as number) - eps;
        residuals(up, plus);
        residuals(down, minus);
        const col = columns[p] as Float64Array;
        for (let i = 0; i < count; i++) col[i] = ((plus[i] as number) - (minus[i] as number)) / (2 * eps);
      }
      const jtj: number[][] = Array.from({ length: 8 }, () => new Array<number>(8).fill(0));
      const jtr = new Array<number>(8).fill(0);
      for (let a = 0; a < 8; a++) {
        const ca = columns[a] as Float64Array;
        let g = 0;
        for (let i = 0; i < count; i++) g += (ca[i] as number) * (r[i] as number);
        jtr[a] = g;
        for (let b = a; b < 8; b++) {
          const cb = columns[b] as Float64Array;
          let s = 0;
          for (let i = 0; i < count; i++) s += (ca[i] as number) * (cb[i] as number);
          (jtj[a] as number[])[b] = s;
          (jtj[b] as number[])[a] = s;
        }
      }
      let stepped = 0;
      let improved = false;
      for (let attempt = 0; attempt < 8; attempt++) {
        const damped = jtj.map((row, a) => row.map((v, b) => (a === b ? v * (1 + lambda) + 1e-9 : v)));
        const delta = solve(damped, jtr.map((v) => -v));
        if (!delta) break;
        const candidate = c.map((v, i) => v + (delta[i] as number));
        const tried = residuals(candidate, next);
        if (tried.cost < cost) {
          stepped = Math.max(...delta.map(Math.abs));
          c = candidate;
          cost = tried.cost;
          match = tried.match;
          [r, next] = [next, r];
          lambda = Math.max(1e-7, lambda / 5);
          improved = true;
          break;
        }
        lambda *= 6;
      }
      if (!improved || stepped < 0.001) break;
    }
    return { c, cost, match };
  };

  /**
   * Half the width, in modules, of the patch of paper one sample averages: its block of
   * pixels, widened by a lens blur of `blur` pixels (1 is a photo as sharp as its pixels).
   */
  const footprint = (blur: number) => Math.sqrt(block * block + blur * blur - 1) / perModule / 2;

  // Begin with the blur under which the decoder's rough corners match best. That tends to be
  // a wide one, which is welcome: a soft pattern pulls the corners in from farther away.
  const scratch = new Float64Array(count);
  let at = 0;
  let lowest = Number.POSITIVE_INFINITY;
  BLURS.forEach((b, i) => {
    half = footprint(b);
    const { cost } = residuals(start.flat(), scratch);
    if (cost < lowest) {
      lowest = cost;
      at = i;
    }
  });
  half = footprint(BLURS[at] as number);
  let result = fit(start.flat());
  // Then, from the fitted corners, try the next blur either way for as long as one fits better.
  const tried = new Set([at]);
  for (;;) {
    let better: { at: number; result: typeof result } | undefined;
    for (const i of [at - 1, at + 1]) {
      if (i < 0 || i >= BLURS.length || tried.has(i)) continue;
      tried.add(i);
      half = footprint(BLURS[i] as number);
      const refit = fit(result.c);
      if (refit.cost < (better?.result.cost ?? result.cost)) better = { at: i, result: refit };
    }
    if (!better) break;
    at = better.at;
    result = better.result;
  }
  const blur = BLURS[at] as number;

  const c = result.c;
  const moved = Math.max(...start.map((p, i) => Math.hypot((c[i * 2] as number) - p[0], (c[i * 2 + 1] as number) - p[1])));
  // A fit that wandered by more than a module or so, or that barely resembles the pattern, is no fit.
  if (!(result.match > 0.75) || moved > Math.max(2, perModule * 1.5)) return undefined;
  return { corners: [[c[0], c[1]], [c[2], c[3]], [c[4], c[5]], [c[6], c[7]]] as Corners, match: result.match, moved, blur };
}
