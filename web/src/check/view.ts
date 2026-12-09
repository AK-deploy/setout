import type { RunView } from '../../../shared/api';
import { mulVec } from '../../../shared/pose/linalg';
import { type Corners, type Intrinsics, type Pose, codeCorners, project } from '../../../shared/pose/pose';
import { ASSUMED_CORNER_NOISE, nudgedPoses } from '../../../shared/place/margin';

const round2 = (v: number) => Math.round(v * 100) / 100;
const round3 = (v: number) => Math.round(v * 1000) / 1000;
const round4 = (v: number) => Math.round(v * 10000) / 10000;

/** The middle of the sorted values: the upper middle for an even count. */
export function median(values: readonly number[]): number {
  if (values.length === 0) throw new Error('No values.');
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] as number;
}

/** The focal length in pixels of a picture of that height, for a camera with that vertical field of view. */
export function focalPx(fovDeg: number, heightPx: number): number {
  return heightPx / 2 / Math.tan((fovDeg * Math.PI) / 360);
}

/** The unit vector on plan, or [0, 0] for a camera that looks straight down and so has no direction on plan. */
export function planDirection(x: number, z: number): [number, number] {
  const length = Math.hypot(x, z);
  if (length < 1e-6) return [0, 0];
  return [x / length, z / length];
}

/** The camera of one picture, for drawing on it later. */
export function captureView(input: {
  fovDeg: number;
  height: number;
  eye: readonly [number, number, number];
  forward: readonly [number, number, number];
  depths: readonly number[];
}): RunView {
  const [dx, dz] = planDirection(input.forward[0], input.forward[2]);
  return {
    focalPx: round2(focalPx(input.fovDeg, input.height)),
    atM: round3(median(input.depths)),
    eye: [round3(input.eye[0]), round3(input.eye[2])],
    towards: [round4(dx), round4(dz)],
  };
}

/**
 * How far off, in centimetres, the outlines of a photograph taken from this view are expected to be: the photo check's own
 * error model (`outlineSpread` of server/photo/pose.ts, written with the shared parts) run for a camera that is known.
 * `pose` and `k` take the code's frame to the vision camera; `points` are the centres of the marked elements in the code's
 * frame; `depths` are their distances along the camera's axis, metres. Undefined when the code is not whole in the picture:
 * a corner outside it or behind the camera.
 */
export function photoErrorCm(input: {
  pose: Pose;
  k: Intrinsics;
  width: number;
  height: number;
  codeSize: number;
  points: readonly [number, number, number][];
  depths: readonly number[];
}): number | undefined {
  const { pose, k, width, height, codeSize, points, depths } = input;
  if (points.length === 0 || points.length !== depths.length) return undefined;
  const code = codeCorners(codeSize);
  for (const c of code) {
    if (mulVec(pose.r, c)[2] + pose.t[2] <= 0) return undefined;
  }
  const corners = code.map((c) => project(pose, k, c)) as Corners;
  for (const [u, v] of corners) {
    if (!(u >= 0 && u <= width && v >= 0 && v <= height)) return undefined;
  }
  const base = points.map((p) => project(pose, k, p));
  const sums = new Array<number>(points.length).fill(0);
  for (const moved of nudgedPoses(pose, k, corners, codeSize, ASSUMED_CORNER_NOISE)) {
    points.forEach((p, i) => {
      const [u, v] = project(moved, k, p);
      const b = base[i] as [number, number];
      sums[i] = (sums[i] as number) + (u - b[0]) ** 2 + (v - b[1]) ** 2;
    });
  }
  // A shift of p pixels at depth z is p·z/f metres on site.
  const metres = sums.map((sum, i) => (Math.sqrt(sum) * (depths[i] as number)) / k.f);
  if (!metres.every((m) => Number.isFinite(m))) return undefined;
  return Math.round(median(metres) * 1000) / 10;
}
