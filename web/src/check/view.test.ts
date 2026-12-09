import { describe, expect, it } from 'vitest';
import { codeCorners, project, type Corners, type Intrinsics, type Pose } from '../../../shared/pose/pose';
import { ASSUMED_CORNER_NOISE, nudgedPoses } from '../../../shared/place/margin';
import { type Mat3, mul3, rodrigues } from '../../../shared/pose/linalg';
import { captureView, focalPx, median, photoErrorCm, planDirection } from './view';

const lens = (2 * Math.atan(1200 / 2 / (0.78 * 1600)) * 180) / Math.PI;

describe('focal length', () => {
  it('is that of the virtual site lens', () => {
    expect(Math.abs(focalPx(lens, 1200) - 1248)).toBeLessThan(0.01);
  });
});

describe('direction on plan', () => {
  it('is a unit vector, or none for a camera looking straight down', () => {
    expect(planDirection(3, 4)).toEqual([0.6, 0.8]);
    expect(planDirection(0, 0)).toEqual([0, 0]);
    expect(planDirection(1e-9, 0)).toEqual([0, 0]);
  });
});

describe('median', () => {
  it('is the middle, the upper middle for an even count, and throws for none', () => {
    expect(median([5, 1, 9])).toBe(5);
    expect(median([4, 2])).toBe(4);
    expect(() => median([])).toThrow('No values.');
  });
});

describe('view of a capture', () => {
  it('carries the lens, the middle distance and the camera on plan', () => {
    const view = captureView({ fovDeg: lens, height: 1200, eye: [-4.5, 1.6, 21.5], forward: [0.5, 0.2, -0.84], depths: [18, 20, 26] });
    expect(view.focalPx).toBe(1248);
    expect(view.atM).toBe(20);
    expect(view.eye).toEqual([-4.5, 21.5]);
    expect(Math.abs(Math.hypot(...view.towards) - 1)).toBeLessThan(0.001);
    expect('outlineErrorCm' in view).toBe(false);
    expect('codeDistanceM' in view).toBe(false);
  });
});

describe('the figure a photograph of the same view would carry', () => {
  const K: Intrinsics = { f: 1248, cx: 800, cy: 600 };
  const SIZE = 0.16;
  const base: Mat3 = [1, 0, 0, 0, -1, 0, 0, 0, -1];
  /** A camera looking at the code (square-on when yaw is 0), `distance` away along its own axis. */
  const stand = (distance: number, yawDeg = 0, side = 0): Pose => {
    const r = mul3(rodrigues([0, (yawDeg * Math.PI) / 180, 0]), base);
    return { r, t: [side, 0, distance] };
  };
  const pointBeyond: [number, number, number] = [2, 3, -18.5];

  it('is a number of centimetres for a building 20 m from the camera, beyond the code, seen square-on', () => {
    const cm = photoErrorCm({ pose: stand(1.5), k: K, width: 1600, height: 1200, codeSize: SIZE, points: [pointBeyond], depths: [20] });
    expect(cm).toBeGreaterThan(5);
    expect(cm).toBeLessThan(60);
  });

  it('is smaller from a step to one side, turned to the code', () => {
    const square = photoErrorCm({ pose: stand(1.5), k: K, width: 1600, height: 1200, codeSize: SIZE, points: [pointBeyond], depths: [20] });
    // The camera 0.75 m to the side of the code's axis and turned to face it.
    const yaw = Math.atan2(0.75, 1.5);
    const r = mul3(rodrigues([0, -yaw, 0]), base);
    const distance = Math.hypot(0.75, 1.5);
    const aside: Pose = { r, t: [0, 0, distance] };
    const side = photoErrorCm({ pose: aside, k: K, width: 1600, height: 1200, codeSize: SIZE, points: [pointBeyond], depths: [20] });
    expect(square).toBeDefined();
    expect(side).toBeDefined();
    expect(side as number).toBeLessThan(square as number);
  });

  it('is not given when a corner of the code is outside the picture', () => {
    const off = photoErrorCm({ pose: { ...stand(1.5), t: [1.0, 0, 1.5] }, k: K, width: 1600, height: 1200, codeSize: SIZE, points: [pointBeyond], depths: [20] });
    expect(off).toBeUndefined();
  });

  it('is not given when the code is behind the camera', () => {
    expect(photoErrorCm({ pose: stand(-1.5), k: K, width: 1600, height: 1200, codeSize: SIZE, points: [pointBeyond], depths: [20] })).toBeUndefined();
  });

  it('equals the figure worked out from the nudged poses and the projection directly', () => {
    const pose = stand(1.5);
    const corners = codeCorners(SIZE).map((c) => project(pose, K, c)) as Corners;
    const points: [number, number, number][] = [pointBeyond, [1, 2, -15]];
    const depths = [21.5, 16.5];
    const base0 = points.map((p) => project(pose, K, p));
    const sums = points.map(() => 0);
    for (const moved of nudgedPoses(pose, K, corners, SIZE, ASSUMED_CORNER_NOISE)) {
      points.forEach((p, i) => {
        const [u, v] = project(moved, K, p);
        sums[i] = (sums[i] as number) + (u - (base0[i] as number[])[0]!) ** 2 + (v - (base0[i] as number[])[1]!) ** 2;
      });
    }
    const metres = sums.map((s, i) => (Math.sqrt(s) * (depths[i] as number)) / K.f);
    const expected = Math.round(median(metres) * 1000) / 10;
    expect(photoErrorCm({ pose, k: K, width: 1600, height: 1200, codeSize: SIZE, points, depths })).toBe(expected);
  });
});
