import { type Mat3, type V3, cross, mul3, mulVec, nearestRotation, norm, rodrigues, solve } from './linalg.js';

/**
 * Camera pose from the four corners of a printed square code.
 *
 * Conventions. The code's own frame has its origin at the centre of the square, x to the right
 * and y up as printed, z out of the paper towards the reader. The camera frame is the usual
 * vision one: x right, y down, z forwards. A pose maps code coordinates to camera coordinates:
 * X_cam = R · X_code + t. Image points are pixels with the origin at the top-left corner.
 */

export interface Intrinsics {
  /** Focal length in pixels. */
  f: number;
  cx: number;
  cy: number;
}

export interface Pose {
  r: Mat3;
  t: V3;
}

export type Pt = [number, number];

/** Corners in the order the detector reports them: top-left, top-right, bottom-right, bottom-left. */
export type Corners = [Pt, Pt, Pt, Pt];

/** The same four corners in the code's frame, for a code of side `size` metres. */
export function codeCorners(size: number): [V3, V3, V3, V3] {
  const h = size / 2;
  return [
    [-h, h, 0],
    [h, h, 0],
    [h, -h, 0],
    [-h, -h, 0],
  ];
}

export function intrinsicsFromFov(width: number, height: number, horizontalFovDeg: number): Intrinsics {
  return { f: width / 2 / Math.tan((horizontalFovDeg * Math.PI) / 360), cx: width / 2, cy: height / 2 };
}

export function project(pose: Pose, k: Intrinsics, p: V3): Pt {
  const c = mulVec(pose.r, p);
  const x = c[0] + pose.t[0];
  const y = c[1] + pose.t[1];
  const z = c[2] + pose.t[2];
  return [k.cx + (k.f * x) / z, k.cy + (k.f * y) / z];
}

/** A point on the code's plane, in metres in the code's frame. */
export type PlanePt = [number, number];

/** Root-mean-square distance in pixels between where points on the code are and where the pose puts them. */
export function planarError(pose: Pose, k: Intrinsics, model: PlanePt[], image: Pt[]): number {
  let sum = 0;
  for (let i = 0; i < model.length; i++) {
    const m = model[i] as PlanePt;
    const [u, v] = project(pose, k, [m[0], m[1], 0]);
    const c = image[i] as Pt;
    sum += (u - c[0]) ** 2 + (v - c[1]) ** 2;
  }
  return Math.sqrt(sum / model.length);
}

/** Root-mean-square distance in pixels between where the corners are and where the pose puts them. */
export function reprojectionError(pose: Pose, k: Intrinsics, corners: Corners, size: number): number {
  return planarError(pose, k, squareCorners(size), corners);
}

function squareCorners(size: number): PlanePt[] {
  return codeCorners(size).map((p) => [p[0], p[1]] as PlanePt);
}

/**
 * The homography taking plane points (x, y) to image points, from four correspondences.
 * Returned row-major with h33 fixed at 1. Undefined when the points are degenerate.
 */
export function homography(from: Pt[], to: Pt[]): Mat3 | undefined {
  const a: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = from[i] as Pt;
    const [u, v] = to[i] as Pt;
    a.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    a.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  const h = solve(a, b);
  if (!h) return undefined;
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1] as Mat3;
}

/** A first pose from the homography between four points on the code's plane and where they are seen. */
export function poseFromPlane(model: PlanePt[], image: Pt[], k: Intrinsics): Pose | undefined {
  const normalised = image.map(([u, v]) => [(u - k.cx) / k.f, (v - k.cy) / k.f] as Pt);
  const h = homography(model, normalised);
  if (!h) return undefined;
  let c1: V3 = [h[0], h[3], h[6]];
  let c2: V3 = [h[1], h[4], h[7]];
  let t: V3 = [h[2], h[5], h[8]];
  const scale = (norm(c1) + norm(c2)) / 2;
  if (scale < 1e-12) return undefined;
  // The code must be in front of the camera.
  const sign = t[2] < 0 ? -1 : 1;
  c1 = c1.map((v) => (v * sign) / scale) as V3;
  c2 = c2.map((v) => (v * sign) / scale) as V3;
  t = t.map((v) => (v * sign) / scale) as V3;
  const c3 = cross(c1, c2);
  const r = nearestRotation([c1[0], c2[0], c3[0], c1[1], c2[1], c3[1], c1[2], c2[2], c3[2]]);
  return { r, t };
}

/** A first pose from the code's four corners. */
export function poseFromHomography(corners: Corners, k: Intrinsics, size: number): Pose | undefined {
  return poseFromPlane(squareCorners(size), corners, k);
}

/** Polish a pose by Levenberg–Marquardt on the reprojection error of points on the code's plane. */
export function refinePlanar(start: Pose, model: PlanePt[], image: Pt[], k: Intrinsics, iterations = 12): Pose {
  const count = model.length * 2;
  const residuals = (p: Pose): number[] => {
    const out: number[] = [];
    for (let i = 0; i < model.length; i++) {
      const m = model[i] as PlanePt;
      const [u, v] = project(p, k, [m[0], m[1], 0]);
      const c = image[i] as Pt;
      out.push(u - c[0], v - c[1]);
    }
    return out;
  };
  const cost = (res: number[]) => res.reduce((s, v) => s + v * v, 0);
  const step = (p: Pose, d: number[]): Pose => ({
    r: mul3(rodrigues([d[0] as number, d[1] as number, d[2] as number]), p.r),
    t: [p.t[0] + (d[3] as number), p.t[1] + (d[4] as number), p.t[2] + (d[5] as number)],
  });

  let pose = start;
  let res = residuals(pose);
  let best = cost(res);
  let lambda = 1e-3;
  for (let it = 0; it < iterations; it++) {
    // Numerical Jacobian: two residuals per point by 6 parameters.
    const jac: number[][] = Array.from({ length: count }, () => new Array<number>(6).fill(0));
    for (let p = 0; p < 6; p++) {
      const eps = p < 3 ? 1e-6 : 1e-6 * Math.max(1, Math.abs(pose.t[2]));
      const d = [0, 0, 0, 0, 0, 0];
      d[p] = eps;
      const moved = residuals(step(pose, d));
      for (let i = 0; i < count; i++) (jac[i] as number[])[p] = ((moved[i] as number) - (res[i] as number)) / eps;
    }
    const jtj: number[][] = Array.from({ length: 6 }, () => new Array<number>(6).fill(0));
    const jtr = new Array<number>(6).fill(0);
    for (let i = 0; i < count; i++) {
      const row = jac[i] as number[];
      for (let a = 0; a < 6; a++) {
        jtr[a] = (jtr[a] as number) + (row[a] as number) * (res[i] as number);
        for (let b = 0; b < 6; b++) (jtj[a] as number[])[b] = ((jtj[a] as number[])[b] as number) + (row[a] as number) * (row[b] as number);
      }
    }
    let improved = false;
    for (let attempt = 0; attempt < 6; attempt++) {
      const damped = jtj.map((row, a) => row.map((v, b) => (a === b ? v * (1 + lambda) + 1e-12 : v)));
      const delta = solve(damped, jtr.map((v) => -v));
      if (!delta) break;
      const candidate = step(pose, delta);
      const candRes = residuals(candidate);
      const candCost = cost(candRes);
      if (candidate.t[2] > 0 && candCost < best) {
        const gain = best - candCost;
        pose = { r: nearestRotation(candidate.r), t: candidate.t };
        res = candRes;
        best = candCost;
        lambda = Math.max(1e-9, lambda / 4);
        improved = true;
        if (gain < 1e-10) return pose;
        break;
      }
      lambda *= 6;
    }
    if (!improved) break;
  }
  return pose;
}

/** Polish a pose on the reprojection error of the code's four corners. */
export function refinePose(start: Pose, corners: Corners, k: Intrinsics, size: number, iterations = 12): Pose {
  return refinePlanar(start, squareCorners(size), corners, k, iterations);
}

export interface Solved {
  pose: Pose;
  /** RMS reprojection error in pixels. */
  error: number;
}

/**
 * Solve the camera's pose from four points on the code's plane. A flat target seen from far
 * away fits two tilts almost equally well; when the last frame's pose is given, the answer
 * closer to it wins unless the other fits clearly better, which keeps the model from flipping
 * between the two.
 */
export function solvePlanar(model: PlanePt[], image: Pt[], k: Intrinsics, previous?: Pose): Solved | undefined {
  const first = poseFromPlane(model, image, k);
  if (!first) return undefined;
  const fresh = refinePlanar(first, model, image, k);
  const freshError = planarError(fresh, k, model, image);
  if (!Number.isFinite(freshError) || fresh.t[2] <= 0) return undefined;
  if (previous) {
    const carried = refinePlanar(previous, model, image, k);
    const carriedError = planarError(carried, k, model, image);
    if (Number.isFinite(carriedError) && carried.t[2] > 0 && carriedError <= freshError * 1.25 + 0.15) {
      return { pose: carried, error: carriedError };
    }
  }
  return { pose: fresh, error: freshError };
}

/** Solve the camera's pose from the code's four corners. */
export function solvePose(corners: Corners, k: Intrinsics, size: number, previous?: Pose): Solved | undefined {
  return solvePlanar(squareCorners(size), corners, k, previous);
}

/**
 * Focal length from one view of points on the code's plane, assuming the principal point is
 * the image centre. The two columns of the homography must be perpendicular and of equal length
 * once the camera matrix is removed, which gives the focal length directly. Views that look at
 * the code almost square-on carry no information and return undefined.
 */
export function focalFromPlane(model: PlanePt[], image: Pt[], width: number, height: number): number | undefined {
  const centred = image.map(([u, v]) => [u - width / 2, v - height / 2] as Pt);
  // Work in units of the points' own spread, so the test below is in pixels whatever the code's size.
  const span = Math.max(...model.map((m) => Math.hypot(m[0], m[1]))) || 1;
  const h = homography(model.map(([x, y]) => [x / span, y / span] as Pt), centred);
  if (!h) return undefined;
  const estimates: number[] = [];
  const perp = h[6] * h[7];
  if (Math.abs(perp) > 1e-9) {
    const f2 = -(h[0] * h[1] + h[3] * h[4]) / perp;
    if (f2 > 0) estimates.push(Math.sqrt(f2));
  }
  const equal = h[6] * h[6] - h[7] * h[7];
  if (Math.abs(equal) > 1e-9) {
    const f2 = (h[1] * h[1] + h[4] * h[4] - h[0] * h[0] - h[3] * h[3]) / equal;
    if (f2 > 0) estimates.push(Math.sqrt(f2));
  }
  if (estimates.length === 0) return undefined;
  // How many pixels the perspective bends the code by. A near square-on view bends it by
  // less than the point noise, and the focal length that comes out of it is noise too.
  const bend = Math.hypot(h[6], h[7]) * Math.max(Math.hypot(h[0], h[3]), Math.hypot(h[1], h[4]));
  if (bend < 6) return undefined;
  const f = estimates.reduce((sum, v) => sum + v, 0) / estimates.length;
  return f > width * 0.3 && f < width * 3 ? f : undefined;
}

/** Focal length from one view of the code's four corners. */
export function focalFromCorners(corners: Corners, width: number, height: number): number | undefined {
  return focalFromPlane(squareCorners(1), corners, width, height);
}

export function median(values: number[]): number | undefined {
  if (values.length === 0) return undefined;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : ((s[mid - 1] as number) + (s[mid] as number)) / 2;
}
