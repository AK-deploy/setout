// Fitting the model to its grid bubbles. Pure geometry, no three.js, so it runs in node.
// The drawing is fitted to its bubbles, not to its members: every bubble stands whole
// inside the margins at every size.
import { gridLetter } from '../../../shared/types';
import type { BuildingElement, Project, Vec3 } from '../../../shared/types';

/** The camera looks from `position` to `target`, +Y up; `fovDeg` is the vertical field of view. */
export interface FitView {
  position: Vec3;
  target: Vec3;
  fovDeg: number;
}

export interface Bounds {
  min: Vec3;
  max: Vec3;
}

export interface Margins {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export const MODEL_MARGINS: Margins = { left: 28, right: 28, top: 18, bottom: 28 };
export const BUBBLE_R = 11.5;

type Size = { width: number; height: number };

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
function normalise(a: Vec3): Vec3 {
  const len = Math.hypot(a[0], a[1], a[2]);
  if (len === 0) throw new RangeError('fit: a direction of length zero');
  return mul(a, 1 / len);
}

function basis(view: FitView): { forward: Vec3; right: Vec3; up: Vec3 } {
  const forward = normalise(sub(view.target, view.position));
  const right = normalise(cross(forward, [0, 1, 0]));
  const up = cross(right, forward);
  return { forward, right, up };
}

/** CSS pixels from the canvas's top left, and the depth in front of the camera. */
export function projectTo(view: FitView, size: Size, p: Vec3): [number, number, number] {
  const { forward, right, up } = basis(view);
  const q = sub(p, view.position);
  const z = dot(q, forward);
  const f = size.height / 2 / Math.tan((view.fovDeg * Math.PI) / 360);
  return [size.width / 2 + (f * dot(q, right)) / z, size.height / 2 - (f * dot(q, up)) / z, z];
}

function extreme(list: readonly Vec3[], pick: (...n: number[]) => number): Vec3 {
  return [
    pick(...list.map((p) => p[0])),
    pick(...list.map((p) => p[1])),
    pick(...list.map((p) => p[2])),
  ];
}

export function boundsOf(elements: readonly Pick<BuildingElement, 'center' | 'size'>[]): Bounds {
  if (elements.length === 0) throw new RangeError('boundsOf: no element');
  const lows = elements.map((e): Vec3 => [
    e.center[0] - e.size[0] / 2,
    e.center[1] - e.size[1] / 2,
    e.center[2] - e.size[2] / 2,
  ]);
  const highs = elements.map((e): Vec3 => [
    e.center[0] + e.size[0] / 2,
    e.center[1] + e.size[1] / 2,
    e.center[2] + e.size[2] / 2,
  ]);
  return { min: extreme(lows, Math.min), max: extreme(highs, Math.max) };
}

export interface GridBubble {
  name: string;
  /** the bubble's centre, on the ground */
  at: Vec3;
  /** where its chain line starts, nearer the building */
  from: Vec3;
}

/** A view narrower than this many CSS pixels brings its bubbles in, so the building gets more of the width. */
export const NARROW_VIEW = 320;

/**
 * The bubbles stand on the two sides of the building that face the eye. Numbers first, then letters.
 * `compact` (a view under `NARROW_VIEW` px wide) brings them in: the stub 0.3 m from the building, the bubble 1.2 m.
 */
export function gridBubbles(
  project: Pick<Project, 'gridX' | 'gridZ'>,
  bounds: Bounds,
  eye: Vec3,
  compact = false,
): GridBubble[] {
  const stub = compact ? 0.3 : 0.6;
  const reach = compact ? 1.2 : 2.3;
  const out: GridBubble[] = [];
  const front = eye[2] >= (bounds.min[2] + bounds.max[2]) / 2;
  const zEdge = front ? bounds.max[2] : bounds.min[2];
  const zSign = front ? 1 : -1;
  project.gridX.forEach((x, i) => {
    out.push({
      name: String(i + 1),
      from: [x, 0, zEdge + zSign * stub],
      at: [x, 0, zEdge + zSign * reach],
    });
  });
  const left = eye[0] < (bounds.min[0] + bounds.max[0]) / 2;
  const xEdge = left ? bounds.min[0] : bounds.max[0];
  const xSign = left ? -1 : 1;
  project.gridZ.forEach((z, i) => {
    out.push({
      name: gridLetter(i),
      from: [xEdge + xSign * stub, 0, z],
      at: [xEdge + xSign * reach, 0, z],
    });
  });
  return out;
}

/**
 * The camera that fits the points and the bubbles (each a circle of bubbleR px) inside the canvas
 * less its margins. `direction` points from the target towards the eye.
 */
export function fitView(
  points: readonly Vec3[],
  bubbles: readonly Vec3[],
  direction: Vec3,
  fovDeg: number,
  size: Size,
  margins: Margins = MODEL_MARGINS,
  bubbleR: number = BUBBLE_R,
): FitView {
  const x0 = margins.left;
  const x1 = size.width - margins.right;
  const y0 = margins.top;
  const y1 = size.height - margins.bottom;
  if (x1 <= x0 || y1 <= y0) throw new RangeError('fitView: the canvas is smaller than its margins');
  if (points.length === 0) throw new RangeError('fitView: no points');
  const dir = normalise(direction);

  let target: Vec3 = mul(add(extreme(points, Math.min), extreme(points, Math.max)), 0.5);

  const viewAt = (t: Vec3, d: number): FitView => ({
    position: add(t, mul(dir, d)),
    target: t,
    fovDeg,
  });

  /** The drawn box of a view, and whether every depth is in front of the camera. */
  const drawn = (view: FitView) => {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let inFront = true;
    const take = (p: Vec3, r: number) => {
      const [x, y, z] = projectTo(view, size, p);
      if (!(z > 0.1)) inFront = false;
      minX = Math.min(minX, x - r);
      maxX = Math.max(maxX, x + r);
      minY = Math.min(minY, y - r);
      maxY = Math.max(maxY, y + r);
    };
    for (const p of points) take(p, 0);
    for (const b of bubbles) take(b, bubbleR);
    return { minX, maxX, minY, maxY, inFront };
  };
  const fits = (view: FitView): boolean => {
    const b = drawn(view);
    return b.inFront && b.minX >= x0 && b.maxX <= x1 && b.minY >= y0 && b.maxY <= y1;
  };
  const smallestDistance = (t: Vec3): number => {
    let lo = 0.5;
    let hi = 2000;
    if (!fits(viewAt(t, hi))) return hi;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (fits(viewAt(t, mid))) hi = mid;
      else lo = mid;
    }
    return hi;
  };

  for (let round = 0; round < 4; round++) {
    const d = smallestDistance(target);
    const view = viewAt(target, d);
    const b = drawn(view);
    const shiftX = (x0 + x1) / 2 - (b.minX + b.maxX) / 2;
    const shiftY = (y0 + y1) / 2 - (b.minY + b.maxY) / 2;
    const mpp = (2 * d * Math.tan((fovDeg * Math.PI) / 360)) / size.height;
    const { right, up } = basis(view);
    target = add(sub(target, mul(right, shiftX * mpp)), mul(up, shiftY * mpp));
  }
  return viewAt(target, smallestDistance(target));
}

/** The id of the point nearest (x, y) when it is under `within` px away; the first wins a tie. */
export function nearestWithin(
  points: readonly { id: string; x: number; y: number }[],
  x: number,
  y: number,
  within = 28,
): string | undefined {
  let best: string | undefined;
  let bestD = within;
  for (const p of points) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) {
      bestD = d;
      best = p.id;
    }
  }
  return best;
}
