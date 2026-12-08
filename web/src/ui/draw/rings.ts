/** Rings and number plates: pure arithmetic, no DOM. */
import type { Box4, Pt } from './picture';

/** One finding that needs a person, as the picture draws it. */
export interface RingItem {
  /** The finding's own number: the only number on the picture. */
  n: number;
  /** The element's outline, in fractions of the stored picture. */
  hull: Pt[];
  /** The outline's box in image-display pixels (left, top, right, bottom); the rings are drawn largest first by its area. */
  box: [number, number, number, number];
  /** "Cannot judge": a dashed white plate. */
  cannot: boolean;
  /** The plate's accessible name, written by the caller. */
  label: string;
  /** When set, the plate shows this text in place of the number (a unit's tag such as "CH-01"). */
  plate?: string;
}

export type RingSource = 'upload' | 'live' | 'virtual';

/** Picture pixels per metre of the scene at the judged distance, on a picture drawn imgW wide (as PU.perM). */
export function perMetre(scale: { focalPx: number; atM: number }, pictureWidth: number, imgW: number): number {
  return (scale.focalPx / scale.atM) * (imgW / pictureWidth);
}

/**
 * How far the ring stands off the outline, in picture pixels. The virtual site places exactly: no growth.
 * Otherwise the placement error when the check has the figure (errorPx = errorCm / 100 * perMetre), and never under 3.
 */
export function ringGrowPx(source: RingSource, errorPx: number | undefined): number {
  if (source === 'virtual') return 0;
  return errorPx === undefined ? 3 : Math.max(3, errorPx);
}

/** The stroke widths of the three polygons and of the mask, for a ring grown E. Ink from E to E + 1, white to E + 4, ink to E + 6. */
export function ringStrokes(E: number): { mask: number; inkOuter: number; paper: number; inkInner: number } {
  return { mask: 2 * E, inkOuter: 2 * E + 12, paper: 2 * E + 8, inkInner: 2 * E + 2 };
}

export const PLATE_H = 28;
const GAP = 3;
const MARGIN = 3;
const EDGE = 2;

/** The plate's width: 28 for one digit, 32 for two; text widens it at the same height. */
export function plateWidth(n: number, text?: string): number {
  if (text === undefined) return String(n).length > 1 ? 32 : 28;
  return Math.max(28, Math.ceil(text.length * 11 + 10));
}

export interface PlatePlace {
  n: number;
  /** The plate's centre. */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PlateOptions {
  /** The visible window, in picture pixels. */
  left: number;
  top: number;
  right: number;
  bottom: number;
  /** How far the rings stand off their outlines. */
  growPx: number;
  /** Boxes a plate keeps clear of (the toggle, the scale bar). */
  avoid?: readonly Box4[];
}

const touches = (a: Box4, b: Box4): boolean => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

/**
 * A place for each item's plate, in the order of items. Each plate tries the spots beside its ring (right, left, above, below,
 * then the four corners). Cost 100 outside the window (or within 2 px of its edge), 50 for each avoided box or earlier plate it
 * touches, 10 for each other ring's box; the lowest cost wins and the first spot wins a tie.
 */
export function placePlates(items: readonly RingItem[], imgW: number, imgH: number, opt: PlateOptions): PlatePlace[] {
  const reach = opt.growPx + 6;
  const avoid = opt.avoid ?? [];
  const rings: Box4[] = items.map((item) => {
    const xs = item.hull.map((p) => p[0] * imgW);
    const ys = item.hull.map((p) => p[1] * imgH);
    return [Math.min(...xs) - reach, Math.min(...ys) - reach, Math.max(...xs) + reach, Math.max(...ys) + reach];
  });
  const placed: PlatePlace[] = [];
  const taken: Box4[] = [];
  items.forEach((item, i) => {
    const b = rings[i]!;
    const w = plateWidth(item.n, item.plate);
    const h = PLATE_H;
    const cx = (b[0] + b[2]) / 2;
    const cy = (b[1] + b[3]) / 2;
    const R = b[2] + GAP + w / 2;
    const L = b[0] - GAP - w / 2;
    const T = b[1] - GAP - h / 2;
    const B = b[3] + GAP + h / 2;
    const spots: [number, number][] = [
      [R, cy],
      [L, cy],
      [cx, T],
      [cx, B],
      [R, T],
      [L, T],
      [R, B],
      [L, B],
    ];
    let best = { x: spots[0]![0], y: spots[0]![1], cost: Number.POSITIVE_INFINITY };
    for (const [x, y] of spots) {
      const q: Box4 = [x - w / 2 - MARGIN, y - h / 2 - MARGIN, x + w / 2 + MARGIN, y + h / 2 + MARGIN];
      let cost = 0;
      if (q[0] < opt.left + EDGE || q[2] > opt.right - EDGE || q[1] < opt.top + EDGE || q[3] > opt.bottom - EDGE) cost += 100;
      for (const o of avoid) if (touches(q, o)) cost += 50;
      for (const o of taken) if (touches(q, o)) cost += 50;
      rings.forEach((r, j) => {
        if (j !== i && touches(q, r)) cost += 10;
      });
      if (cost < best.cost) best = { x, y, cost };
    }
    placed.push({ n: item.n, x: best.x, y: best.y, w, h });
    taken.push([best.x - w / 2 - MARGIN, best.y - h / 2 - MARGIN, best.x + w / 2 + MARGIN, best.y + h / 2 + MARGIN]);
  });
  return placed;
}
