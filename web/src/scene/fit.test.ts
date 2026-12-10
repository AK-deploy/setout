import { describe, expect, it } from 'vitest';
import { demoProject } from '../../../shared/demo';
import type { Vec3 } from '../../../shared/types';
import {
  BUBBLE_R,
  MODEL_MARGINS,
  boundsOf,
  fitView,
  gridBubbles,
  nearestWithin,
  projectTo,
  type FitView,
} from './fit';

const project = demoProject();
const bounds = boundsOf(project.elements);
const h = 12.45;
const span = 12.45;
const direction: Vec3 = [-span * 1.1, h * 0.75 + span * 0.35 - h * 0.38, span * 1.45];
const FOV = 40;
const mid: Vec3 = [
  (bounds.min[0] + bounds.max[0]) / 2,
  (bounds.min[1] + bounds.max[1]) / 2,
  (bounds.min[2] + bounds.max[2]) / 2,
];
const eyeFrom = (d: Vec3): Vec3 => [mid[0] + d[0], mid[1] + d[1], mid[2] + d[2]];

function corners(): Vec3[] {
  const out: Vec3[] = [];
  for (const x of [bounds.min[0], bounds.max[0]])
    for (const y of [bounds.min[1], bounds.max[1]])
      for (const z of [bounds.min[2], bounds.max[2]]) out.push([x, y, z]);
  return out;
}

describe('projectTo', () => {
  const view: FitView = { position: [0, 0, 20], target: [0, 0, 0], fovDeg: 40 };
  const size = { width: 300, height: 200 };
  it('puts a point on the axis in the middle and one above it higher', () => {
    const [x, y] = projectTo(view, size, [0, 0, 0]);
    expect(x).toBeCloseTo(150);
    expect(y).toBeCloseTo(100);
    expect(projectTo(view, size, [0, 2, 0])[1]).toBeLessThan(100);
  });
  it('gives the depth', () => {
    expect(projectTo(view, size, [0, 0, 10])[2]).toBeCloseTo(10);
  });
});

describe('gridBubbles', () => {
  it('stands on the front and the left for an eye in front and to the left', () => {
    const list = gridBubbles(project, bounds, eyeFrom(direction));
    expect(list.map((b) => b.name)).toEqual(['1', '2', '3', '4', 'A', 'B', 'C']);
    for (const b of list.slice(0, 4)) expect(b.at[2]).toBeGreaterThan(bounds.max[2]);
    for (const b of list.slice(4)) expect(b.at[0]).toBeLessThan(bounds.min[0]);
    const [first, lettered] = [list[0]!, list[4]!];
    for (const b of list) {
      expect(b.at[1]).toBe(0);
      expect(b.from[1]).toBe(0);
    }
    expect(first.at[2] - first.from[2]).toBeCloseTo(1.7);
    expect(lettered.from[0] - lettered.at[0]).toBeCloseTo(1.7);
  });
  it('brings its bubbles in on a narrow view: the stub 0.3 m and the bubble 1.2 m from the building', () => {
    const list = gridBubbles(project, bounds, eyeFrom(direction), true);
    const first = list[0]!;
    const lettered = list[4]!;
    expect(first.from[2] - bounds.max[2]).toBeCloseTo(0.3);
    expect(first.at[2] - bounds.max[2]).toBeCloseTo(1.2);
    expect(bounds.min[0] - lettered.at[0]).toBeCloseTo(1.2);
    expect(bounds.min[0] - lettered.from[0]).toBeCloseTo(0.3);
  });
  it('stands on the rear and the right for an eye behind and to the right', () => {
    const list = gridBubbles(project, bounds, eyeFrom([-direction[0], direction[1], -direction[2]]));
    for (const b of list.slice(0, 4)) {
      expect(b.at[2]).toBeLessThan(bounds.min[2]);
      expect(b.from[2] - b.at[2]).toBeCloseTo(1.7);
    }
    for (const b of list.slice(4)) {
      expect(b.at[0]).toBeGreaterThan(bounds.max[0]);
      expect(b.at[0] - b.from[0]).toBeCloseTo(1.7);
    }
  });
});

describe('fitView', () => {
  const sizes = [
    { width: 276, height: 256 },
    { width: 860, height: 620 },
  ];
  for (const size of sizes) {
    it(`keeps every bubble whole at ${size.width} by ${size.height}`, () => {
      const m = MODEL_MARGINS;
      const bubbles = gridBubbles(project, bounds, eyeFrom(direction)).map((b) => b.at);
      const pts = corners();
      const view = fitView(pts, bubbles, direction, FOV, size);
      const x0 = m.left;
      const x1 = size.width - m.right;
      const y0 = m.top;
      const y1 = size.height - m.bottom;
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      const take = (p: Vec3, r: number) => {
        const [x, y] = projectTo(view, size, p);
        minX = Math.min(minX, x - r);
        maxX = Math.max(maxX, x + r);
        minY = Math.min(minY, y - r);
        maxY = Math.max(maxY, y + r);
      };
      for (const p of pts) {
        const [x, y] = projectTo(view, size, p);
        expect(x).toBeGreaterThanOrEqual(x0);
        expect(x).toBeLessThanOrEqual(x1);
        expect(y).toBeGreaterThanOrEqual(y0);
        expect(y).toBeLessThanOrEqual(y1);
        take(p, 0);
      }
      for (const b of bubbles) {
        const [x, y] = projectTo(view, size, b);
        expect(x - BUBBLE_R).toBeGreaterThanOrEqual(x0 - 1e-6);
        expect(x + BUBBLE_R).toBeLessThanOrEqual(x1 + 1e-6);
        expect(y - BUBBLE_R).toBeGreaterThanOrEqual(y0 - 1e-6);
        expect(y + BUBBLE_R).toBeLessThanOrEqual(y1 + 1e-6);
        take(b, BUBBLE_R);
      }
      const [gl, gr, gt, gb] = [minX - x0, x1 - maxX, minY - y0, y1 - maxY] as [number, number, number, number];
      const gaps = [gl, gr, gt, gb];
      expect(Math.min(...gaps.map(Math.abs))).toBeLessThan(1);
      const dx = (minX + maxX) / 2 - (x0 + x1) / 2;
      const dy = (minY + maxY) / 2 - (y0 + y1) / 2;
      // centred on the axis that has room (the other axis is the one that touches)
      const roomX = Math.abs(gl) > 1 || Math.abs(gr) > 1;
      const roomY = Math.abs(gt) > 1 || Math.abs(gb) > 1;
      if (roomX) expect(Math.abs(dx)).toBeLessThan(2);
      if (roomY) expect(Math.abs(dy)).toBeLessThan(2);
    });
  }
  it('throws when the canvas is smaller than its margins', () => {
    expect(() => fitView(corners(), [], direction, FOV, { width: 40, height: 40 })).toThrow(RangeError);
  });
});

describe('nearestWithin', () => {
  const pts = [
    { id: 'a', x: 100, y: 100 },
    { id: 'b', x: 200, y: 100 },
    { id: 'c', x: 300, y: 300 },
  ];
  it('returns the nearest within 28 px', () => {
    expect(nearestWithin(pts, 120, 100)).toBe('a');
  });
  it('returns nothing when the nearest is 30 px away', () => {
    expect(nearestWithin(pts, 100, 130)).toBeUndefined();
  });
});
