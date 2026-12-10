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

describe('cropWindow minH', () => {
  const whole = pts([0, 1], [0.5, 0.5]);

  it('draws a low picture larger to the least height and shows less of its width', () => {
    const w = cropWindow({ width: 1600, height: 900 }, 360, undefined, whole, { minH: 250 });
    expect(w.imgH).toBe(250);
    expect(w.imgW).toBeCloseTo((250 * 1600) / 900, 6);
    expect(w.w).toBe(360);
    expect(w.height).toBe(250);
  });

  it('gives 202.5 with no minH', () => {
    const w = cropWindow({ width: 1600, height: 900 }, 360, undefined, whole);
    expect(w.imgH).toBeCloseTo(202.5, 6);
    expect(w.height).toBeCloseTo(202.5, 6);
  });

  it('leaves a picture already taller than minH unchanged', () => {
    const a = cropWindow({ width: 900, height: 1200 }, 360, 204, pts([0.5, 0.5], [0.3, 0.5]), { minH: 250 });
    const b = cropWindow({ width: 900, height: 1200 }, 360, 204, pts([0.5, 0.5], [0.3, 0.5]));
    expect(a).toEqual(b);
  });

  it('keeps the window centred on the focus', () => {
    const w = cropWindow({ width: 1600, height: 900 }, 360, undefined, pts([0.5, 0.5], [0.5, 0.5]), { minH: 250 });
    expect(w.left).toBe(Math.round(0.5 * w.imgW - 180));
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

describe('cropWindow bottom', () => {
  it('draws the picture larger so a height-limited window ends at the bottom share', () => {
    const w = cropWindow({ width: 1600, height: 1200 }, 798, 500, [], { bottom: 920 / 1200 });
    expect(w.top + w.height).toBeLessThanOrEqual(w.imgH * (920 / 1200) + 0.5);
    expect(w.height).toBe(500);
    expect(w.imgH).toBeCloseTo(500 / (920 / 1200), 5);
  });

  it('leaves the window alone when it already ends above the limit', () => {
    const w = cropWindow({ width: 1600, height: 1200 }, 400, 200, [], { bottom: 920 / 1200 });
    expect(w.imgW).toBe(400);
    expect(w.height).toBe(200);
  });
});
