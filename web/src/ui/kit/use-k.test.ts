import { describe, expect, it } from 'vitest';
import { kOf } from './useK';

describe('picture pixels per screen pixel', () => {
  it('is the viewBox over the box for a fitted SVG', () => {
    expect(kOf({ width: 1280, height: 960 }, { width: 360, height: 270 }, false)).toBeCloseTo(1280 / 360, 10);
  });
  it('takes the smaller ratio when the SVG covers its box and the larger when it fits', () => {
    const vb = { width: 1062, height: 1144 };
    const box = { width: 360, height: 300 };
    expect(kOf(vb, box, true)).toBeCloseTo(Math.min(1062 / 360, 1144 / 300), 10);
    expect(kOf(vb, box, true)).toBeCloseTo(2.95, 2);
    expect(kOf(vb, box, false)).toBeCloseTo(Math.max(1062 / 360, 1144 / 300), 10);
    expect(kOf(vb, box, false)).toBeCloseTo(3.8133, 3);
  });
  it('is 1 for a box of the viewBox own size', () => {
    expect(kOf({ width: 200, height: 200 }, { width: 200, height: 200 }, false)).toBe(1);
    expect(kOf({ width: 200, height: 200 }, { width: 200, height: 200 }, true)).toBe(1);
  });
  it('gives no scale before the box has a size', () => {
    expect(kOf({ width: 100, height: 100 }, { width: 0, height: 0 }, false)).toBeUndefined();
    expect(kOf({ width: 0, height: 0 }, { width: 10, height: 10 }, false)).toBeUndefined();
  });
});
