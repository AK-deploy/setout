import jsqr from 'jsqr';
import type { Corners } from '../../shared/pose/pose.js';

/**
 * Finding QR codes in a photograph. The decoder works best, and fastest, when the code fills
 * a fair part of what it is given. So the frame is first tried whole at a moderate size, which
 * finds a sheet that is a few percent of the picture's width or more; then at half that size,
 * which steadies a large, soft code; then in overlapping tiles at full size, which lets a small
 * code in a large photo be the main thing in its tile.
 *
 * The decoder's time depends on what is in the picture: seconds for a frame full of fine
 * texture. The search therefore has a time budget, and gives up on a photo with no code to be
 * found rather than hold the server. The corners it reports are rough, and coarser still when
 * found on a reduced frame; `refine.ts` sharpens them on the full-size pixels.
 */

// The package is CommonJS and exports the function itself, with a `default` alias.
type Decoder = typeof import('jsqr').default;
const decode: Decoder = typeof jsqr === 'function' ? (jsqr as unknown as Decoder) : (jsqr as unknown as { default: Decoder }).default;

/** A decoded photograph: RGBA bytes, top row first. */
export interface Pixels {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
}

export interface FoundCode {
  text: string;
  /** Top-left, top-right, bottom-right, bottom-left of the code as printed, in pixels of the whole frame. */
  corners: Corners;
  /** QR version: the code has 17 + 4 × version modules on a side. */
  version: number;
  /** Which pass found it: the whole frame, the whole frame reduced, or a tile of it. */
  via: 'frame' | 'reduced' | 'tile';
}

/** The whole frame is searched at no more than this many pixels. */
const WHOLE_FRAME_PIXELS = 2_500_000;
/** Tiles smaller than this are not worth cutting: a code that small could not be read anyway. */
const MIN_TILE = 240;
/** No new pass is started once the search has run this long, milliseconds. */
export const SEARCH_BUDGET_MS = 5000;

function scan(pixels: Pixels): { text: string; corners: Corners; version: number } | undefined {
  let code: ReturnType<Decoder>;
  try {
    code = decode(pixels.rgba, pixels.width, pixels.height, { inversionAttempts: 'dontInvert' });
  } catch {
    // A frame the decoder chokes on is the same as a frame with no code.
    return undefined;
  }
  // The decoder now and then "reads" an empty code out of clutter. That is not a code.
  if (!code || code.data === '') return undefined;
  const l = code.location;
  return {
    text: code.data,
    version: code.version,
    corners: [
      [l.topLeftCorner.x, l.topLeftCorner.y],
      [l.topRightCorner.x, l.topRightCorner.y],
      [l.bottomRightCorner.x, l.bottomRightCorner.y],
      [l.bottomLeftCorner.x, l.bottomLeftCorner.y],
    ],
  };
}

/** The frame at 1/k of its size, each pixel the mean of a k × k block. */
export function shrink(pixels: Pixels, k: number): Pixels {
  if (k === 1) return pixels;
  const width = Math.floor(pixels.width / k);
  const height = Math.floor(pixels.height / k);
  const rgba = new Uint8ClampedArray(width * height * 4);
  const src = pixels.rgba;
  const n = k * k;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let dy = 0; dy < k; dy++) {
        let i = ((y * k + dy) * pixels.width + x * k) * 4;
        for (let dx = 0; dx < k; dx++, i += 4) {
          r += src[i] as number;
          g += src[i + 1] as number;
          b += src[i + 2] as number;
        }
      }
      const o = (y * width + x) * 4;
      rgba[o] = Math.round(r / n);
      rgba[o + 1] = Math.round(g / n);
      rgba[o + 2] = Math.round(b / n);
      rgba[o + 3] = 255;
    }
  }
  return { width, height, rgba };
}

function cut(pixels: Pixels, left: number, top: number, width: number, height: number): Pixels {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    const from = ((top + y) * pixels.width + left) * 4;
    rgba.set(pixels.rgba.subarray(from, from + width * 4), y * width * 4);
  }
  return { width, height, rgba };
}

/**
 * Every distinct code the passes can find, in the order found. A generator, so the caller can
 * stop at the first code that is the one it wants and skip the slower passes.
 */
export function* findCodes(pixels: Pixels, budgetMs: number = SEARCH_BUDGET_MS, now: () => number = Date.now): Generator<FoundCode> {
  const started = now();
  const spent = () => now() - started >= budgetMs;
  const seen: FoundCode[] = [];
  const fresh = (found: FoundCode): boolean => {
    const cx = (found.corners[0][0] + found.corners[2][0]) / 2;
    const cy = (found.corners[0][1] + found.corners[2][1]) / 2;
    const size = Math.hypot(found.corners[0][0] - found.corners[2][0], found.corners[0][1] - found.corners[2][1]);
    // The same code found again by a later pass sits in the same place.
    const again = seen.some((s) => s.text === found.text && Math.hypot((s.corners[0][0] + s.corners[2][0]) / 2 - cx, (s.corners[0][1] + s.corners[2][1]) / 2 - cy) < size / 2);
    if (!again) seen.push(found);
    return !again;
  };

  // The whole frame, reduced if it is large, then at half that.
  const k = Math.max(1, Math.ceil(Math.sqrt((pixels.width * pixels.height) / WHOLE_FRAME_PIXELS)));
  for (const factor of [k, k * 2]) {
    if (factor > k && (spent() || Math.min(pixels.width, pixels.height) / factor < MIN_TILE)) break;
    const whole = scan(shrink(pixels, factor));
    if (!whole) continue;
    const found: FoundCode = { text: whole.text, version: whole.version, corners: whole.corners.map(([x, y]) => [x * factor, y * factor]) as Corners, via: factor === 1 ? 'frame' : 'reduced' };
    if (fresh(found)) yield found;
  }

  // Tiles of a half, then a quarter, of the frame each way, each overlapping its neighbours by half.
  for (const parts of [2, 4]) {
    const tw = Math.floor(pixels.width / parts);
    const th = Math.floor(pixels.height / parts);
    if (Math.min(tw, th) < MIN_TILE) break;
    const steps = parts * 2 - 1;
    for (let j = 0; j < steps; j++) {
      for (let i = 0; i < steps; i++) {
        if (spent()) return;
        const left = Math.min(pixels.width - tw, Math.floor((i * tw) / 2));
        const top = Math.min(pixels.height - th, Math.floor((j * th) / 2));
        const tile = scan(cut(pixels, left, top, tw, th));
        if (!tile) continue;
        const found: FoundCode = { text: tile.text, version: tile.version, corners: tile.corners.map(([x, y]) => [x + left, y + top]) as Corners, via: 'tile' };
        if (fresh(found)) yield found;
      }
    }
  }
}

/** Brightness of each pixel, 0 to 255, for the sub-pixel refinement of a code's corners. */
export function luminance(pixels: Pixels): Uint8Array {
  const out = new Uint8Array(pixels.width * pixels.height);
  const src = pixels.rgba;
  for (let i = 0, p = 0; i < out.length; i++, p += 4) out[i] = ((src[p] as number) * 77 + (src[p + 1] as number) * 150 + (src[p + 2] as number) * 29 + 128) >> 8;
  return out;
}
