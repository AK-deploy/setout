import { describe, expect, it } from 'vitest';
import { cropWindow, hullPoints, PHONE_WIDTH_SHARE, type Pt } from './picture';

const pts = (xs: [number, number], ys: [number, number]): Pt[] => [
  [xs[0], ys[0]],
  [xs[1], ys[1]],
];

describe('cropWindow', () => {
  it('centres a portrait picture on the focus rows', () => {
    const w = cropWindow({ width: 900, height: 1200 }, 360, 204, pts([0.5, 0.5], [0.3, 0.5]));
    expect(w.imgW).toBe(360);
    expect(w.imgH).toBe(480);
    expect(w.top).toBe(90);
    expect(w.height).toBe(204);
    expect(w.left).toBe(0);
  });

  it('starts at the top left with no focus', () => {
    const w = cropWindow({ width: 900, height: 1200 }, 360, 204, []);
    expect(w.top).toBe(0);
    expect(w.left).toBe(0);
    expect(w.height).toBe(204);
  });

  it('cuts a landscape picture to the upright share around the focus', () => {
    const w = cropWindow({ width: 1600, height: 1200 }, 360, undefined, pts([0.45, 0.75], [0.5, 0.5]), { minWidthShare: PHONE_WIDTH_SHARE });
    expect(w.imgW).toBeCloseTo(640, 6);
    expect(w.imgH).toBeCloseTo(480, 6);
    expect(w.left).toBe(204);
  });

  it('never cuts off the flagged: a wide spread widens the window', () => {
    const w = cropWindow({ width: 1600, height: 1200 }, 360, undefined, pts([0.05, 0.95], [0.5, 0.5]), { minWidthShare: PHONE_WIDTH_SHARE });
    expect(w.imgW).toBeCloseTo(367.3, 1);
  });

  it('ignores minWidthShare for a portrait picture', () => {
    const w = cropWindow({ width: 900, height: 1200 }, 360, undefined, pts([0.45, 0.75], [0.5, 0.5]), { minWidthShare: PHONE_WIDTH_SHARE });
    expect(w.imgW).toBe(360);
    expect(w.left).toBe(0);
  });

  it('shows the whole height with no maxH', () => {
    expect(cropWindow({ width: 900, height: 1200 }, 360, undefined, []).height).toBe(480);
  });
});

describe('hullPoints', () => {
  it('writes one decimal each', () => {
    expect(hullPoints([[0.5, 0.25]], 360, 480)).toBe('180.0,120.0');
    expect(
      hullPoints(
        [
          [0, 0],
          [1, 1],
        ],
        360,
        480,
      ),
    ).toBe('0.0,0.0 360.0,480.0');
  });
});
