import { describe, expect, it } from 'vitest';
import { brokenTickPath, boxOfPoints, centreOf, clampBox, cornersOf, openBox, stationPlaces, tickPath } from './ticks';

describe('the camera view marks', () => {
  it('the open ticks stand at the centre', () => {
    expect(openBox(360, 673)).toEqual([113, 269.5, 247, 403.5]);
    const b = openBox(200, 673);
    expect(b[2] - b[0]).toBe(120);
  });

  it('a box round points, its centre and corners', () => {
    const box = boxOfPoints([[10, 20], [50, 20], [50, 60], [10, 60]]);
    expect(box).toEqual([4, 14, 56, 66]);
    expect(centreOf(box)).toEqual([30, 40]);
    expect(cornersOf(box)).toEqual([[4, 14], [56, 14], [56, 66], [4, 66]]);
  });

  it('a code out of view is shown at the nearest edge', () => {
    const out = clampBox([400, 100, 460, 160], 360, 673);
    expect(centreOf(out)).toEqual([336, 130]);
    expect(out[2] - out[0]).toBe(60);
    expect(out[3] - out[1]).toBe(60);
    const inside: [number, number, number, number] = [100, 100, 160, 160];
    expect(clampBox(inside, 360, 673)).toEqual(inside);
  });

  it('the corner marks', () => {
    expect(tickPath(0, 17)).toBe('M0 17V0H17');
    expect(tickPath(1, 17)).toBe('M0 17V0H-17');
    expect(tickPath(2, 17)).toBe('M0 -17V0H-17');
    expect(tickPath(3, 17)).toBe('M0 -17V0H17');
    expect(brokenTickPath(0)).toBe('M0 10V0H10M0 21V31M21 0H31');
    expect(brokenTickPath(0, 2)).toBe('M0 12V0H12M0 19V33M19 0H33');
  });

  it('the stations', () => {
    const p = stationPlaces(360, 673);
    expect(p.centre[0][0]).toBe(80);
    expect(p.centre[1][0]).toBe(280);
    expect(p.centre[0][1]).toBe(601);
    expect(p.centre[1][1]).toBe(601);
    expect(p.apex[0][1]).toBe(563);
    expect(p.apex[1][1]).toBe(563);
  });
});
