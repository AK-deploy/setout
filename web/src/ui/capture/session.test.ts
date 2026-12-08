import { describe, expect, it } from 'vitest';
import { FUSION } from '../../pose/fusion';
import type { Corners } from '../../../../shared/pose/pose';
import { finderSize, holdLeft, scaleCorners } from './session';

describe('the camera and pose loop, pure pieces', () => {
  it('turns the time since the code was seen into the seconds the sensors can still hold', () => {
    expect(holdLeft(0.6)).toBeCloseTo(FUSION.holdSeconds - 0.6, 10);
    expect(holdLeft(FUSION.holdSeconds + 5)).toBe(0);
  });

  it('gives the finder the stream at 1280 px on its longer side, or its own size when that is no more', () => {
    expect(finderSize(3840, 2160)).toEqual({ width: 1280, height: 720 });
    expect(finderSize(2160, 3840)).toEqual({ width: 720, height: 1280 });
    expect(finderSize(1280, 720)).toEqual({ width: 1280, height: 720 });
    expect(finderSize(640, 480)).toEqual({ width: 640, height: 480 });
  });

  it('scales the corners found in the finder back to the stream', () => {
    const found: Corners = [
      [100, 50],
      [200, 50],
      [200, 150],
      [100, 150],
    ];
    expect(scaleCorners(found, 3)).toEqual([
      [300, 150],
      [600, 150],
      [600, 450],
      [300, 450],
    ]);
  });
});
