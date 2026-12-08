import { describe, expect, it } from 'vitest';
import { type Intrinsics, type Pose, project, solvePlanar, solvePose } from './pose.js';
import { darkCentroid, refinePatterns } from './refine.js';
import { type Mat3, mul3, rodrigues, rotationAngle } from './linalg.js';

/** Draw a picture by asking, for 6 × 6 points inside each pixel, whether that point is dark. */
function draw(width: number, height: number, dark: (x: number, y: number) => boolean): Uint8ClampedArray {
  const px = new Uint8ClampedArray(width * height * 4);
  const n = 6;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let hits = 0;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (dark(x + (i + 0.5) / n, y + (j + 0.5) / n)) hits++;
      const g = Math.round(240 - (hits / (n * n)) * 225);
      px.set([g, g, g, 255], (y * width + x) * 4);
    }
  }
  return px;
}

describe('darkCentroid', () => {
  it('finds the centre of a small dark square to a few hundredths of a pixel', () => {
    for (const [cx, cy, half, turn] of [
      [20.0, 20.0, 4.2, 0],
      [20.37, 19.81, 4.2, 0.2],
      [21.6, 20.25, 3.1, -0.5],
      [19.9, 21.4, 1.4, 0.3],
    ] as const) {
      const c = Math.cos(turn);
      const s = Math.sin(turn);
      const px = draw(40, 40, (x, y) => {
        const u = (x - cx) * c + (y - cy) * s;
        const v = -(x - cx) * s + (y - cy) * c;
        return Math.abs(u) <= half && Math.abs(v) <= half;
      });
      const found = darkCentroid(px, 40, 40, [cx + 0.8, cy - 0.6], half * 1.6 + 2);
      expect(found, `${cx},${cy}`).toBeDefined();
      expect(Math.hypot((found?.[0] ?? 0) - cx, (found?.[1] ?? 0) - cy)).toBeLessThan(0.05);
    }
  });

  it('is not pulled by a dark ring round the white ring', () => {
    // A finder pattern: 3 × 3 dark centre, white ring to 2.5, dark ring to 3.5, at 2.8 px a module.
    const m = 2.8;
    const cx = 30.3;
    const cy = 29.6;
    const px = draw(60, 60, (x, y) => {
      const d = Math.max(Math.abs(x - cx), Math.abs(y - cy)) / m;
      return d <= 1.5 || (d > 2.5 && d <= 3.5);
    });
    const found = darkCentroid(px, 60, 60, [cx - 0.7, cy + 0.9], 2.2 * m);
    expect(Math.hypot((found?.[0] ?? 0) - cx, (found?.[1] ?? 0) - cy)).toBeLessThan(0.05);
  });

  it('refuses a flat patch, a white patch, and a blob that runs out of the window', () => {
    const flat = draw(30, 30, () => false);
    expect(darkCentroid(flat, 30, 30, [15, 15], 6)).toBeUndefined();
    const edge = draw(30, 30, (x) => x > 15);
    expect(darkCentroid(edge, 30, 30, [18, 15], 6)).toBeUndefined();
    const far = draw(30, 30, (x, y) => Math.hypot(x - 4, y - 4) < 2);
    expect(darkCentroid(far, 30, 30, [20, 20], 5)).toBeUndefined();
  });
});

describe('refinePatterns', () => {
  const K: Intrinsics = { f: 700, cx: 320, cy: 240 };
  const SIZE = 0.16;
  const N = 29;
  // The code seen from 1.2 m, turned and tilted.
  const base: Mat3 = [1, 0, 0, 0, -1, 0, 0, 0, -1];
  const truth: Pose = { r: mul3(rodrigues([0.25, 0, 0]), mul3(rodrigues([0, -0.4, 0]), mul3(rodrigues([0, 0, 0.1]), base))), t: [-0.05, 0.03, 1.2] };
  const centre = (mx: number, my: number) => project(truth, K, [(mx / N - 0.5) * SIZE, (0.5 - my / N) * SIZE, 0]);

  /** Whether a point of the picture falls on a dark part of the code's four patterns. */
  function dark(x: number, y: number): boolean {
    // Find the point's place on the code by inverting the projection with a few Newton steps.
    let mx = N / 2;
    let my = N / 2;
    for (let i = 0; i < 6; i++) {
      const [u, v] = centre(mx, my);
      const [ux, vx] = centre(mx + 0.01, my);
      const [uy, vy] = centre(mx, my + 0.01);
      const a = (ux - u) / 0.01;
      const b = (uy - u) / 0.01;
      const c = (vx - v) / 0.01;
      const d = (vy - v) / 0.01;
      const det = a * d - b * c;
      mx += (d * (x - u) - b * (y - v)) / det;
      my += (-c * (x - u) + a * (y - v)) / det;
    }
    if (mx < 0 || my < 0 || mx > N || my > N) return false;
    const finder = (fx: number, fy: number) => {
      const dist = Math.max(Math.abs(mx - fx), Math.abs(my - fy));
      return dist <= 1.5 || (dist > 2.5 && dist <= 3.5);
    };
    const align = Math.max(Math.abs(mx - (N - 6.5)), Math.abs(my - (N - 6.5)));
    return finder(3.5, 3.5) || finder(N - 3.5, 3.5) || finder(3.5, N - 3.5) || align <= 0.5 || (align > 1.5 && align <= 2.5);
  }
  const px = draw(640, 480, dark);
  // What a decoder hands over: each centre, out by up to a pixel.
  const rough = (mx: number, my: number, dx: number, dy: number): [number, number] => {
    const [u, v] = centre(mx, my);
    return [u + dx, v + dy];
  };
  const patterns = { topLeft: rough(3.5, 3.5, 0.6, -0.4), topRight: rough(N - 3.5, 3.5, -0.5, 0.7), bottomLeft: rough(3.5, N - 3.5, 0.4, 0.5), alignment: rough(N - 6.5, N - 6.5, -0.4, -0.3), modules: N };

  it('places the four centres within a tenth of a pixel and names where each is on the code', () => {
    const points = refinePatterns(px, 640, 480, patterns, SIZE);
    expect(points).toHaveLength(4);
    const want = [centre(3.5, 3.5), centre(N - 3.5, 3.5), centre(3.5, N - 3.5), centre(N - 6.5, N - 6.5)];
    points?.forEach((p, i) => expect(Math.hypot(p.image[0] - (want[i]?.[0] ?? 0), p.image[1] - (want[i]?.[1] ?? 0))).toBeLessThan(0.1));
    expect(points?.[0]?.model[0]).toBeCloseTo((3.5 / N - 0.5) * SIZE, 9);
    expect(points?.[0]?.model[1]).toBeCloseTo((0.5 - 3.5 / N) * SIZE, 9);
  });

  it('poses the camera several times better than corners half a pixel out', () => {
    const points = refinePatterns(px, 640, 480, patterns, SIZE) ?? [];
    const fine = solvePlanar(points.map((p) => p.model), points.map((p) => p.image), K);
    const h = SIZE / 2;
    const corner = (x: number, y: number, dx: number, dy: number): [number, number] => {
      const [u, v] = project(truth, K, [x, y, 0]);
      return [u + dx, v + dy];
    };
    const coarse = solvePose([corner(-h, h, 0.5, -0.4), corner(h, h, -0.3, 0.5), corner(h, -h, 0.4, 0.5), corner(-h, -h, -0.5, -0.3)], K, SIZE);
    const fineAngle = rotationAngle(truth.r, fine?.pose.r ?? truth.r);
    const coarseAngle = rotationAngle(truth.r, coarse?.pose.r ?? truth.r);
    expect((fineAngle * 180) / Math.PI).toBeLessThan(0.25);
    expect(coarseAngle).toBeGreaterThan(fineAngle * 3);
  });

  it('falls back when there is no alignment pattern, the code is too small, or a centre is not there', () => {
    expect(refinePatterns(px, 640, 480, { ...patterns, alignment: undefined }, SIZE)).toBeUndefined();
    expect(refinePatterns(px, 640, 480, { ...patterns, modules: 21 }, SIZE)).toBeUndefined();
    expect(refinePatterns(px, 640, 480, { ...patterns, topRight: [600, 40] }, SIZE)).toBeUndefined();
    const tiny = { topLeft: [10, 10] as [number, number], topRight: [30, 10] as [number, number], bottomLeft: [10, 30] as [number, number], alignment: [26, 26] as [number, number], modules: N };
    expect(refinePatterns(px, 640, 480, tiny, SIZE)).toBeUndefined();
  });
});
