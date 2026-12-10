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
  /** The finding is a pass (seen built) that a person is still asked to look at: its plate is paper with an ink edge, never the red plate of Not built. */
  ok?: boolean;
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

/** The stroke widths of the three polygons and of the mask, for a ring grown E. Ink from E to E + 2, paper to E + 5, ink to E + 7. */
export function ringStrokes(E: number): { mask: number; inkOuter: number; paper: number; inkInner: number } {
  return { mask: 2 * E, inkOuter: 2 * E + 14, paper: 2 * E + 10, inkInner: 2 * E + 4 };
}

export const PLATE_H = 34;
/** How far a plate stands clear of its ring's box, on its leader. */
export const STANDOFF = 12;
/** Rings whose centres are closer than this stand their plates in one column. */
export const CLOSE = 40;
/** The distance between the plates of a column: one 48 px target each. */
export const PITCH = 48;
const MARGIN = 3;
const EDGE = 2;

/** The plate's width: 34 for one or two digits, 42 for three; text widens it at the same height. */
export function plateWidth(n: number, text?: string): number {
  if (text === undefined) return String(n).length > 2 ? 42 : 34;
  return Math.max(34, Math.ceil(text.length * 11 + 12));
}

export interface PlatePlace {
  n: number;
  /** The plate's centre. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** From the plate's centre to the nearest point of its ring's box. */
  leader: { x1: number; y1: number; x2: number; y2: number };
  /** The plate stands in a column with the plates of the rings close to its own. */
  column: boolean;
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
const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), hi);

/**
 * A place for each item's plate, in the order of items, each on a leader to its ring's box.
 * Rings whose centres are closer than CLOSE (directly or through others) form a cluster: its plates stand in one column on the
 * nearer side, PITCH apart, in the order of their rings from top to bottom. The other plates try the spots beside their ring
 * (right, left, above, below, then the four corners): cost 100 outside the window (or within 2 px of its edge), 50 for each
 * avoided box or earlier plate it touches, 10 for each other ring's box; the lowest cost wins and the first spot wins a tie.
 */
export function placePlates(items: readonly RingItem[], imgW: number, imgH: number, opt: PlateOptions): PlatePlace[] {
  const reach = opt.growPx + 7;
  const avoid = opt.avoid ?? [];
  const rings: Box4[] = items.map((item) => {
    const xs = item.hull.map((p) => p[0] * imgW);
    const ys = item.hull.map((p) => p[1] * imgH);
    return [Math.min(...xs) - reach, Math.min(...ys) - reach, Math.max(...xs) + reach, Math.max(...ys) + reach];
  });
  const centres = rings.map((b) => ({ x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2 }));

  // Clusters of close rings (union-find).
  const parent = items.map((_, i) => i);
  const find = (i: number): number => {
    let r = i;
    while (parent[r] !== r) r = parent[r]!;
    return r;
  };
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      if (Math.hypot(centres[i]!.x - centres[j]!.x, centres[i]!.y - centres[j]!.y) < CLOSE) parent[find(j)] = find(i);
    }
  }
  const groups = new Map<number, number[]>();
  items.forEach((_, i) => {
    const r = find(i);
    const g = groups.get(r);
    if (g) g.push(i);
    else groups.set(r, [i]);
  });
  const clusters = [...groups.values()].filter((g) => g.length >= 2).sort((a, b) => b.length - a.length || a[0]! - b[0]!);

  const placed: (PlatePlace | undefined)[] = items.map(() => undefined);
  const taken: Box4[] = [];
  const plateBox = (x: number, y: number, w: number, h: number): Box4 => [x - w / 2 - MARGIN, y - h / 2 - MARGIN, x + w / 2 + MARGIN, y + h / 2 + MARGIN];
  const leaderOf = (x: number, y: number, b: Box4): PlatePlace['leader'] => ({ x1: x, y1: y, x2: clamp(x, b[0], b[2]), y2: clamp(y, b[1], b[3]) });

  for (const cluster of clusters) {
    const left = Math.min(...cluster.map((i) => rings[i]![0]));
    const right = Math.max(...cluster.map((i) => rings[i]![2]));
    const w = Math.max(...cluster.map((i) => plateWidth(items[i]!.n, items[i]!.plate)));
    const leftX = left - STANDOFF - w / 2;
    const rightX = right + STANDOFF + w / 2;
    const [firstX, otherX] = (left + right) / 2 < (opt.left + opt.right) / 2 ? [leftX, rightX] : [rightX, leftX];
    const inside = (x: number): boolean => x - w / 2 >= opt.left + EDGE && x + w / 2 <= opt.right - EDGE;
    const x = inside(firstX) ? firstX : inside(otherX) ? otherX : clamp(firstX, opt.left + EDGE + w / 2, opt.right - EDGE - w / 2);

    const order = [...cluster].sort((a, b) => centres[a]!.y - centres[b]!.y || items[a]!.n - items[b]!.n);
    const m = order.length;
    const mean = order.reduce((s, i) => s + centres[i]!.y, 0) / m;
    let y0 = mean - (PITCH * (m - 1)) / 2;
    if (y0 - 24 < opt.top + EDGE) y0 = opt.top + EDGE + 24;
    const over = y0 + PITCH * (m - 1) + 24 - (opt.bottom - EDGE);
    if (over > 0 && PITCH * (m - 1) + 48 <= opt.bottom - opt.top - 2 * EDGE) y0 -= over;
    order.forEach((i, k) => {
      const y = y0 + k * PITCH;
      const pw = plateWidth(items[i]!.n, items[i]!.plate);
      placed[i] = { n: items[i]!.n, x, y, w: pw, h: PLATE_H, leader: leaderOf(x, y, rings[i]!), column: true };
      taken.push(plateBox(x, y, pw, PLATE_H));
    });
  }

  items.forEach((item, i) => {
    if (placed[i]) return;
    const b = rings[i]!;
    const w = plateWidth(item.n, item.plate);
    const h = PLATE_H;
    const { x: cx, y: cy } = centres[i]!;
    const R = b[2] + STANDOFF + w / 2;
    const L = b[0] - STANDOFF - w / 2;
    const T = b[1] - STANDOFF - h / 2;
    const B = b[3] + STANDOFF + h / 2;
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
      const q = plateBox(x, y, w, h);
      let cost = 0;
      if (q[0] < opt.left + EDGE || q[2] > opt.right - EDGE || q[1] < opt.top + EDGE || q[3] > opt.bottom - EDGE) cost += 100;
      for (const o of avoid) if (touches(q, o)) cost += 50;
      for (const o of taken) if (touches(q, o)) cost += 50;
      rings.forEach((r, j) => {
        if (j !== i && touches(q, r)) cost += 10;
      });
      if (cost < best.cost) best = { x, y, cost };
    }
    placed[i] = { n: item.n, x: best.x, y: best.y, w, h, leader: leaderOf(best.x, best.y, b), column: false };
    taken.push(plateBox(best.x, best.y, w, h));
  });
  return placed as PlatePlace[];
}
