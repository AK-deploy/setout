import type { CheckRun } from '../../../../shared/api';
import type { BuildingElement } from '../../../../shared/types';

/**
 * The camera of a stored check, worked out from what the check holds: the eye and the direction on plan and the focal
 * length of its view, and for every mark the outline of an element whose box the project knows and its distance from
 * the eye. A check whose camera does not fit says so; no stand-in camera is made.
 */

type V3 = [number, number, number];

export interface ViewCamera {
  eye: V3;
  forward: V3;
  right: V3;
  up: V3;
  focalPx: number;
  width: number;
  height: number;
}

export type ViewCameraResult =
  | { ok: true; camera: ViewCamera; residualPx: number }
  | { ok: false; reason: 'no_view' | 'no_direction' | 'no_marks' | 'no_fit' };

const dot = (a: readonly number[], b: readonly number[]): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;

/** [u, v, z]: the pixel of a point and its depth along the camera's axis. */
export function projectPoint(c: ViewCamera, p: readonly [number, number, number]): [number, number, number] {
  const q: V3 = [p[0] - c.eye[0], p[1] - c.eye[1], p[2] - c.eye[2]];
  const z = dot(q, c.forward);
  return [c.width / 2 + (c.focalPx * dot(q, c.right)) / z, c.height / 2 - (c.focalPx * dot(q, c.up)) / z, z];
}

/** Angles in radians; a positive pitch looks up. `towards` is a unit vector on plan. */
export function cameraAt(
  eye: [number, number, number],
  towards: readonly [number, number],
  pitch: number,
  roll: number,
  focalPx: number,
  width: number,
  height: number,
): ViewCamera {
  const [dx, dz] = towards;
  const cp = Math.cos(pitch);
  const forward: V3 = [dx * cp, Math.sin(pitch), dz * cp];
  const right0: V3 = [-dz, 0, dx];
  const up0: V3 = [
    right0[1] * forward[2] - right0[2] * forward[1],
    right0[2] * forward[0] - right0[0] * forward[2],
    right0[0] * forward[1] - right0[1] * forward[0],
  ];
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  const right: V3 = [right0[0] * cr + up0[0] * sr, right0[1] * cr + up0[1] * sr, right0[2] * cr + up0[2] * sr];
  const up: V3 = [up0[0] * cr - right0[0] * sr, up0[1] * cr - right0[1] * sr, up0[2] * cr - right0[2] * sr];
  return { eye, forward, right, up, focalPx, width, height };
}

interface Target {
  /** The eight corners of the element's box. */
  corners: V3[];
  /** The stored hull's bounding box in pixels: left, top, right, bottom. */
  box: [number, number, number, number];
}

const NEAR = 0.05;
const DEG = Math.PI / 180;

/** The summed residual and the number of marks counted, for a camera held as its parts (no allocation in the loop). */
function residualOf(c: ViewCamera, targets: readonly Target[]): number {
  const { eye, forward, right, up, focalPx, width, height } = c;
  let sum = 0;
  let counted = 0;
  for (const t of targets) {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    let behind = false;
    for (const p of t.corners) {
      const qx = p[0] - eye[0];
      const qy = p[1] - eye[1];
      const qz = p[2] - eye[2];
      const z = qx * forward[0] + qy * forward[1] + qz * forward[2];
      if (z <= NEAR) {
        behind = true;
        break;
      }
      const u = width / 2 + (focalPx * (qx * right[0] + qy * right[1] + qz * right[2])) / z;
      const v = height / 2 - (focalPx * (qx * up[0] + qy * up[1] + qz * up[2])) / z;
      if (u < x0) x0 = u;
      if (u > x1) x1 = u;
      if (v < y0) y0 = v;
      if (v > y1) y1 = v;
    }
    if (behind) continue;
    sum += Math.abs(x0 - t.box[0]) + Math.abs(y0 - t.box[1]) + Math.abs(x1 - t.box[2]) + Math.abs(y1 - t.box[3]);
    counted += 1;
  }
  if (counted * 2 < targets.length || counted === 0) return Infinity;
  return sum / (4 * counted);
}

interface Fit {
  residual: number;
  pitch: number;
  roll: number;
}

function fitAt(
  eye: V3,
  towards: readonly [number, number],
  targets: readonly Target[],
  focalPx: number,
  width: number,
  height: number,
  withRoll: boolean,
): Fit {
  const at = (pitch: number, roll: number): number =>
    residualOf(cameraAt(eye, towards, pitch * DEG, roll * DEG, focalPx, width, height), targets);
  let best: Fit = { residual: Infinity, pitch: 0, roll: 0 };
  const pass = (p0: number, p1: number, r0: number, r1: number, step: number): void => {
    for (let pi = 0; p0 + pi * step <= p1 + step / 2; pi += 1) {
      const pitch = p0 + pi * step;
      for (let ri = 0; r0 + ri * step <= r1 + step / 2; ri += 1) {
        const roll = r0 + ri * step;
        const residual = at(pitch, roll);
        if (residual < best.residual) best = { residual, pitch, roll };
      }
    }
  };
  if (withRoll) pass(-80, 80, -20, 20, 1);
  else pass(-80, 80, 0, 0, 1);
  if (!Number.isFinite(best.residual)) return best;
  for (const step of [0.1, 0.01, 0.001]) {
    const { pitch, roll } = best;
    pass(pitch - 10 * step, pitch + 10 * step, withRoll ? roll - 10 * step : 0, withRoll ? roll + 10 * step : 0, step);
  }
  return best;
}

const kept = new WeakMap<object, ViewCameraResult>();

export function viewCamera(
  run: Pick<CheckRun, 'width' | 'height' | 'view' | 'marks' | 'source'>,
  elements: readonly Pick<BuildingElement, 'id' | 'center' | 'size'>[],
): ViewCameraResult {
  const hit = kept.get(run.marks);
  if (hit) return hit;
  const result = work(run, elements);
  kept.set(run.marks, result);
  return result;
}

function work(
  run: Pick<CheckRun, 'width' | 'height' | 'view' | 'marks' | 'source'>,
  elements: readonly Pick<BuildingElement, 'id' | 'center' | 'size'>[],
): ViewCameraResult {
  const view = run.view;
  if (!view) return { ok: false, reason: 'no_view' };
  if (view.towards[0] === 0 && view.towards[1] === 0) return { ok: false, reason: 'no_direction' };
  const byId = new Map(elements.map((e) => [e.id, e]));
  const [ex, ez] = view.eye;
  const targets: Target[] = [];
  let widest = -Infinity;
  let centreY = 0;
  for (const m of run.marks) {
    const e = byId.get(m.elementId);
    if (!e || typeof m.depth !== 'number') continue;
    if (m.hull.some((p) => p[0] <= -1 || p[0] >= 2 || p[1] <= -1 || p[1] >= 2)) continue;
    const [cx, cy, cz] = e.center;
    const [sx, sy, sz] = e.size;
    const corners: V3[] = [];
    for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) corners.push([cx + (a * sx) / 2, cy + (b * sy) / 2, cz + (c * sz) / 2]);
    const xs = m.hull.map((p) => p[0] * run.width);
    const ys = m.hull.map((p) => p[1] * run.height);
    targets.push({ corners, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] });
    const h2 = m.depth * m.depth - (ex - cx) ** 2 - (ez - cz) ** 2;
    if (h2 > widest) {
      widest = h2;
      centreY = cy;
    }
  }
  if (targets.length < 1) return { ok: false, reason: 'no_marks' };
  const a = Math.sqrt(Math.max(0, widest));
  const withRoll = run.source !== 'virtual';
  let best: { residual: number; pitch: number; roll: number; y: number } | undefined;
  for (const y of [centreY + a, centreY - a]) {
    const fit = fitAt([ex, y, ez], view.towards, targets, view.focalPx, run.width, run.height, withRoll);
    if (!best || fit.residual < best.residual) best = { ...fit, y };
  }
  if (!best || !(best.residual <= 0.002 * run.width)) return { ok: false, reason: 'no_fit' };
  return {
    ok: true,
    camera: cameraAt([ex, best.y, ez], view.towards, best.pitch * DEG, best.roll * DEG, view.focalPx, run.width, run.height),
    residualPx: best.residual,
  };
}
