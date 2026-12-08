import { describe, expect, it } from 'vitest';
import type { V3 } from '../../shared/pose/linalg.js';
import { type Camera, Frame, NEAR, cameraPosition, downsample, drawBox, drawRectangle, drawTriangle, lookAt, projectPoint, scaleCamera, toCamera } from './raster.js';

/** A camera at the origin looking down +z: camera coordinates are world coordinates. */
const straight = (width: number, height: number, f: number): Camera => ({ r: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [0, 0, 0], f, cx: width / 2, cy: height / 2, width, height });

/** The camera-space point that lands on picture point (u, v) at depth z. */
const at = (camera: Camera, u: number, v: number, z: number): V3 => [((u - camera.cx) * z) / camera.f, ((v - camera.cy) * z) / camera.f, z];

const count = (frame: Frame, id: number) => (frame.ids as Uint16Array).reduce((n, v) => n + (v === id ? 1 : 0), 0);

describe('triangles', () => {
  const camera = straight(100, 100, 100);

  it('covers exactly the pixels whose centres lie inside', () => {
    const frame = new Frame(100, 100);
    // A right triangle with corners at (20, 20), (80, 20) and (20, 80) in the picture.
    drawTriangle(frame, camera, at(camera, 20, 20, 10), at(camera, 80, 20, 10), at(camera, 20, 80, 10), 7, [10, 20, 30]);
    const ids = frame.ids as Uint16Array;
    let covered = 0;
    for (let y = 0; y < 100; y++) {
      for (let x = 0; x < 100; x++) {
        // Pixel (x, y) has its centre at (x + 0.5, y + 0.5); the hypotenuse is u + v = 100.
        const inside = x >= 20 && y >= 20 && x + 0.5 + y + 0.5 <= 100;
        expect(ids[y * 100 + x], `pixel ${x},${y}`).toBe(inside ? 7 : 0);
        if (inside) covered++;
      }
    }
    expect(covered).toBe(1830);
    expect(frame.depthAt(30, 30)).toBeCloseTo(10, 4);
    expect(frame.depthAt(90, 90)).toBe(Number.POSITIVE_INFINITY);
    expect([...(frame.rgb as Uint8Array).subarray((30 * 100 + 30) * 3, (30 * 100 + 30) * 3 + 3)]).toEqual([10, 20, 30]);
  });

  it('draws the same pixels whichever way round the corners are given', () => {
    const a = new Frame(100, 100);
    const b = new Frame(100, 100);
    const p = [at(camera, 12.3, 15.9, 4), at(camera, 91.2, 33.3, 9), at(camera, 40.7, 88.8, 6)] as const;
    drawTriangle(a, camera, p[0], p[1], p[2], 1);
    drawTriangle(b, camera, p[2], p[1], p[0], 1);
    expect(count(a, 1)).toBeGreaterThan(1000);
    expect(a.ids).toEqual(b.ids);
  });

  it('leaves no gap and no double edge between two triangles that share a side', () => {
    const frame = new Frame(100, 100);
    const [p, q, r, s] = [at(camera, 10.2, 10.7, 5), at(camera, 90.4, 12.1, 5), at(camera, 88.9, 91.3, 5), at(camera, 9.6, 89.2, 5)];
    drawTriangle(frame, camera, p, q, r, 1);
    drawTriangle(frame, camera, p, r, s, 2);
    // Every pixel well inside the quadrilateral belongs to one triangle or the other.
    for (let y = 14; y < 88; y++) for (let x = 12; x < 88; x++) expect((frame.ids as Uint16Array)[y * 100 + x], `${x},${y}`).not.toBe(0);
  });

  it('gives the nearer surface the pixel, in either drawing order', () => {
    const near: [V3, V3, V3] = [at(camera, 30, 30, 5), at(camera, 70, 30, 5), at(camera, 30, 70, 5)];
    const far: [V3, V3, V3] = [at(camera, 10, 10, 9), at(camera, 90, 10, 9), at(camera, 10, 90, 9)];
    for (const order of ['near first', 'far first']) {
      const frame = new Frame(100, 100);
      if (order === 'near first') drawTriangle(frame, camera, ...near, 1);
      drawTriangle(frame, camera, ...far, 2);
      if (order === 'far first') drawTriangle(frame, camera, ...near, 1);
      expect((frame.ids as Uint16Array)[35 * 100 + 35], order).toBe(1);
      expect((frame.ids as Uint16Array)[15 * 100 + 15], order).toBe(2);
      expect(frame.depthAt(35, 35), order).toBeCloseTo(5, 4);
      expect(frame.depthAt(15, 15), order).toBeCloseTo(9, 4);
      // The near triangle keeps every one of its own pixels: 40 + 39 + … + 1 of them.
      expect(count(frame, 1), order).toBe(820);
    }
  });

  it('keeps the first surface drawn when two lie in the same plane', () => {
    const frame = new Frame(100, 100);
    drawTriangle(frame, camera, at(camera, 10, 10, 8), at(camera, 90, 10, 8), at(camera, 10, 90, 8), 1);
    drawTriangle(frame, camera, at(camera, 10, 10, 8), at(camera, 90, 10, 8), at(camera, 10, 90, 8), 2);
    expect(count(frame, 2)).toBe(0);
  });

  it('interpolates depth correctly across a triangle that slants away', () => {
    const frame = new Frame(100, 100);
    // The plane z = 10 + x, seen through the whole frame: near on the left, far on the right.
    const on = (x: number, y: number): V3 => [x, y, 10 + x];
    drawTriangle(frame, camera, on(-4, -8), on(6, -8), on(6, 8), 1);
    drawTriangle(frame, camera, on(-4, -8), on(6, 8), on(-4, 8), 1);
    for (const [x, y] of [[20, 50], [50, 50], [65, 30], [80, 70]] as const) {
      // The ray through the pixel's centre meets the plane where z = 10 + (u − cx)·z/f.
      const slope = (x + 0.5 - 50) / 100;
      expect(frame.depthAt(x, y), `${x},${y}`).toBeCloseTo(10 / (1 - slope), 3);
    }
    // Depth is not linear on screen: the middle pixel is nearer than midway between the ends.
    const mid = frame.depthAt(50, 50);
    expect((frame.depthAt(20, 50) + frame.depthAt(80, 50)) / 2 - mid).toBeGreaterThan(0.5);
  });
});

describe('the near plane', () => {
  it('cuts a triangle that passes through the camera plane instead of wrapping it round', () => {
    // Level ground 1.6 m below a camera that looks at the horizon, running from behind the camera to far ahead.
    const camera = lookAt([0, 1.6, 0], [0, 1.6, -10], 40, 64, 48);
    const frame = new Frame(64, 48);
    drawRectangle(frame, camera, [-200, 0, 50], [400, 0, 0], [0, 0, -250], 3, [1, 2, 3]);
    const ids = frame.ids as Uint16Array;
    for (let y = 0; y < 48; y++) {
      for (let x = 0; x < 64; x++) {
        // Above the horizon (the middle row) there is no ground; below it there is nothing else.
        expect(ids[y * 64 + x], `${x},${y}`).toBe(y >= 24 ? 3 : 0);
      }
    }
    // A pixel v rows below the horizon sees the ground at depth 1.6·f/v.
    for (const y of [25, 30, 47]) expect(frame.depthAt(10, y)).toBeCloseTo((1.6 * 40) / (y + 0.5 - 24), 3);
    expect(frame.depth.every((w) => Number.isFinite(w) && w >= 0 && w <= 1 / NEAR + 1e-3)).toBe(true);
  });

  it('draws nothing for geometry wholly behind the camera', () => {
    const camera = straight(40, 40, 40);
    const frame = new Frame(40, 40);
    drawTriangle(frame, camera, [-1, -1, -5], [1, -1, -5], [0, 1, -2], 1);
    drawBox(frame, camera, [0, 0, -3], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], 2);
    expect(frame.depth.every((w) => w === 0)).toBe(true);
  });

  it('survives a corner exactly on the camera plane and a box with the camera inside it', () => {
    const camera = straight(40, 40, 40);
    const frame = new Frame(40, 40);
    drawTriangle(frame, camera, [0, 0, 0], [5, 0, 4], [0, 5, 4], 1);
    drawTriangle(frame, camera, [-1e6, 0, 1e-9], [1e6, 0, 1e-9], [0, 1, 3], 1);
    drawBox(frame, camera, [0, 0, 0], [[3, 0, 0], [0, 3, 0], [0, 0, 3]], 2);
    expect(frame.depth.every((w) => Number.isFinite(w) && w >= 0 && w <= 1 / NEAR + 1e-3)).toBe(true);
    expect((frame.ids as Uint16Array).every((v) => v <= 2)).toBe(true);
  });
});

describe('boxes', () => {
  it('draws a box as the outline of its corners, shading only the faces that look at the camera', () => {
    const camera = lookAt([4, 3, 8], [0, 0.5, 0], 120, 160, 120);
    const frame = new Frame(160, 120);
    const normals: string[] = [];
    drawBox(frame, camera, [0, 0.5, 0], [[1, 0, 0], [0, 0.5, 0], [0, 0, 1.5]], 5, (n) => {
      normals.push(n.map((v) => Math.round(v)).join(','));
      return [200, 0, 0];
    });
    // From in front, to the right and above, the camera sees the +x, +y and +z faces.
    expect(normals.sort()).toEqual(['0,0,1', '0,1,0', '1,0,0']);
    const corners: [number, number][] = [];
    for (const dx of [-1, 1]) for (const dy of [0, 1]) for (const dz of [-1.5, 1.5]) corners.push(projectPoint(camera, [dx, dy, dz]) as [number, number]);
    const ids = frame.ids as Uint16Array;
    let x0 = 1e9;
    let x1 = -1e9;
    let y0 = 1e9;
    let y1 = -1e9;
    ids.forEach((v, i) => {
      if (v !== 5) return;
      x0 = Math.min(x0, i % 160);
      x1 = Math.max(x1, i % 160);
      y0 = Math.min(y0, Math.floor(i / 160));
      y1 = Math.max(y1, Math.floor(i / 160));
    });
    // The drawn pixels reach the projected corners to within a pixel.
    expect(Math.abs(x0 - Math.min(...corners.map((c) => c[0])))).toBeLessThanOrEqual(1);
    expect(Math.abs(x1 + 1 - Math.max(...corners.map((c) => c[0])))).toBeLessThanOrEqual(1);
    expect(Math.abs(y0 - Math.min(...corners.map((c) => c[1])))).toBeLessThanOrEqual(1);
    expect(Math.abs(y1 + 1 - Math.max(...corners.map((c) => c[1])))).toBeLessThanOrEqual(1);
  });

  it('hides a box behind a nearer one', () => {
    const camera = lookAt([0, 1, 10], [0, 1, 0], 100, 120, 90);
    const frame = new Frame(120, 90);
    drawBox(frame, camera, [0, 1, 0], [[0.5, 0, 0], [0, 0.5, 0], [0, 0, 0.5]], 1);
    drawBox(frame, camera, [0, 1, 4], [[1, 0, 0], [0, 1, 0], [0, 0, 0.1]], 2);
    expect(count(frame, 1)).toBe(0);
    expect(count(frame, 2)).toBeGreaterThan(1000);
    expect(frame.depthAt(60, 45)).toBeCloseTo(10 - 4.1, 3);
  });
});

describe('cameras', () => {
  it('puts what it looks at in the middle, right on the right and up at the top', () => {
    const camera = lookAt([3, 1.6, 12], [1, 4, -2], 500, 640, 480);
    const centre = projectPoint(camera, [1, 4, -2]) as [number, number];
    expect(centre[0]).toBeCloseTo(320, 6);
    expect(centre[1]).toBeCloseTo(240, 6);
    expect((projectPoint(camera, [1, 5, -2]) as [number, number])[1]).toBeLessThan(240);
    // Looking towards −z from +z, the world's +x is on the right.
    expect((projectPoint(camera, [2, 4, -2]) as [number, number])[0]).toBeGreaterThan(320);
    expect(projectPoint(camera, [3, 1.6, 30])).toBeUndefined();
    expect(cameraPosition(camera).map((v) => Math.round(v * 1e9) / 1e9)).toEqual([3, 1.6, 12]);
    expect(toCamera(camera, [3, 1.6, 12]).every((v) => Math.abs(v) < 1e-9)).toBe(true);
  });

  it('scales with the picture', () => {
    const camera = lookAt([3, 1.6, 12], [1, 4, -2], 500, 640, 480);
    const big = scaleCamera(camera, 2.5);
    const p = projectPoint(camera, [2, 2, 1]) as [number, number];
    const q = projectPoint(big, [2, 2, 1]) as [number, number];
    expect([big.width, big.height]).toEqual([1600, 1200]);
    expect(q[0]).toBeCloseTo(p[0] * 2.5, 9);
    expect(q[1]).toBeCloseTo(p[1] * 2.5, 9);
  });
});

describe('downsample', () => {
  it('averages each block', () => {
    const rgb = new Uint8Array(4 * 2 * 3);
    // Two 2 × 2 blocks: one half black and half white, one all (40, 80, 120).
    for (const i of [0, 1]) rgb.set([255, 255, 255], i * 3);
    for (const i of [2, 3, 6, 7]) rgb.set([40, 80, 120], i * 3);
    expect([...downsample(rgb, 4, 2, 2)]).toEqual([128, 128, 128, 40, 80, 120]);
    expect(downsample(rgb, 4, 2, 1)).toBe(rgb);
  });
});
