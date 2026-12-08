import type { RunView } from '../../../shared/api';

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
