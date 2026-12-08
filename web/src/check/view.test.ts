import { describe, expect, it } from 'vitest';
import { captureView, focalPx, median, planDirection } from './view';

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
