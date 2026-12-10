import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AimMark } from './AimMark';
import type { Pt } from './picture';
import { Rings } from './RingLayer';
import { PITCH, STANDOFF, perMetre, placePlates, plateWidth, ringGrowPx, ringStrokes, type PlatePlace, type RingItem } from './rings';

const W = 360;
const H = 480;

/** An item whose outline is the rectangle [x0, y0, x1, y1] in picture pixels of a W x H picture. */
function item(n: number, r: [number, number, number, number], extra: Partial<RingItem> = {}): RingItem {
  const hull: Pt[] = [
    [r[0] / W, r[1] / H],
    [r[2] / W, r[1] / H],
    [r[2] / W, r[3] / H],
    [r[0] / W, r[3] / H],
  ];
  return { n, hull, box: r, cannot: false, label: `${n}, Column B3, Not built`, ...extra };
}

const win = { left: 0, top: 0, right: W, bottom: H, growPx: 4 };
const overlaps = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }): boolean =>
  Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2;

describe('perMetre', () => {
  it('is pixels per metre at the judged distance, on the drawn picture', () => {
    expect(perMetre({ focalPx: 1248, atM: 19.2 }, 900, 360)).toBe(26);
  });
});

describe('ringGrowPx', () => {
  it('grows by the placement error, never under 3, and not at all on the virtual site', () => {
    expect(ringGrowPx('upload', 4.394)).toBe(4.394);
    expect(ringGrowPx('upload', 1)).toBe(3);
    expect(ringGrowPx('live', undefined)).toBe(3);
    expect(ringGrowPx('virtual', 9)).toBe(0);
  });
});

describe('ringStrokes', () => {
  it('gives the four widths', () => {
    expect(ringStrokes(4)).toEqual({ mask: 8, inkOuter: 22, paper: 18, inkInner: 12 });
  });
});

describe('placePlates', () => {
  it('puts the plate right of a ring in the middle, centred on it', () => {
    const [p] = placePlates([item(1, [150, 200, 210, 280])], W, H, win);
    // the ring box is the outline grown by growPx + 7 = 11: [139, 189, 221, 291]
    expect(p!.x).toBe(221 + STANDOFF + 17);
    expect(p!.y).toBe(240);
    expect(p!.column).toBe(false);
    expect(p!.leader).toEqual({ x1: p!.x, y1: 240, x2: 221, y2: 240 });
  });

  it('puts it on the left against the right edge', () => {
    const [p] = placePlates([item(1, [290, 200, 350, 280])], W, H, win);
    expect(p!.x).toBe(279 - STANDOFF - 17);
    expect(p!.y).toBe(240);
    expect(p!.leader.x2).toBe(279);
  });

  it('moves to the next spot when the first is in a box to avoid', () => {
    const first = placePlates([item(1, [150, 200, 210, 280])], W, H, win)[0]!;
    const avoid: [number, number, number, number][] = [[first.x - 10, first.y - 10, first.x + 10, first.y + 10]];
    const [p] = placePlates([item(1, [150, 200, 210, 280])], W, H, { ...win, avoid });
    expect(p!.x).toBeLessThan(150);
    expect(p!.y).toBe(240);
  });

  it('keeps two plates apart', () => {
    const [a, b] = placePlates([item(1, [100, 200, 150, 260]), item(2, [165, 200, 215, 260])], W, H, win);
    expect(overlaps(a!, b!)).toBe(false);
  });

  it('widens a plate for a tag', () => {
    const [a, b] = placePlates([item(1, [100, 200, 150, 260]), item(2, [100, 300, 150, 360], { plate: 'CH-01' })], W, H, win);
    expect(b!.w).toBeGreaterThan(a!.w);
    expect(plateWidth(1, 'CH-01')).toBe(67);
  });

  it('is 34 wide for two digits and 42 for three', () => {
    expect(plateWidth(7)).toBe(34);
    expect(plateWidth(56)).toBe(34);
    expect(plateWidth(120)).toBe(42);
  });
});

/** Three rings, 20 px apart in a line, with their left edge at x0. */
const three = (x0: number, y0: number): RingItem[] => [
  item(1, [x0, y0, x0 + 30, y0 + 30]),
  item(2, [x0, y0 + 20, x0 + 30, y0 + 50]),
  item(3, [x0, y0 + 40, x0 + 30, y0 + 70]),
];

describe('a column', () => {
  it('stands the plates of close rings in one column on the left, 48 apart, top to bottom', () => {
    const items = three(80, 200);
    const out = placePlates([items[2]!, items[0]!, items[1]!], W, H, win);
    const [c, a, b] = out as [PlatePlace, PlatePlace, PlatePlace];
    expect(new Set([a.x, b.x, c.x]).size).toBe(1);
    expect(a.x).toBe(80 - 11 - STANDOFF - 17);
    expect(b.y - a.y).toBe(PITCH);
    expect(c.y - b.y).toBe(PITCH);
    expect(a.n).toBe(1);
    expect(c.n).toBe(3);
    for (const p of out) expect(p.column).toBe(true);
    // each leader ends on its own ring's box (grown by 11): ring k spans y 200 + 20 (k - 1) - 11 to + 41
    for (const p of [a, b, c]) {
      const top = 200 + 20 * (p.n - 1) - 11;
      expect(p.leader).toEqual({ x1: p.x, y1: p.y, x2: 69, y2: Math.min(Math.max(p.y, top), top + 52) });
    }
  });

  it('stands on the right near the right edge', () => {
    const out = placePlates(three(250, 200), W, H, win);
    const x = out[0]!.x;
    expect(new Set(out.map((p) => p.x)).size).toBe(1);
    expect(x).toBe(280 + 11 + STANDOFF + 17);
  });

  it('is a column for two rings 39 apart and not for two 41 apart', () => {
    const close = placePlates([item(1, [100, 200, 130, 230]), item(2, [100, 239, 130, 269])], W, H, win);
    expect(close.map((p) => p.column)).toEqual([true, true]);
    const far = placePlates([item(1, [100, 200, 130, 230]), item(2, [100, 241, 130, 271])], W, H, win);
    expect(far.map((p) => p.column)).toEqual([false, false]);
  });

  it('chains rings through the one between them', () => {
    const out = placePlates([item(1, [100, 100, 130, 130]), item(2, [100, 130, 130, 160]), item(3, [100, 160, 130, 190])], W, H, win);
    expect(out.map((p) => p.column)).toEqual([true, true, true]);
    expect(new Set(out.map((p) => p.x)).size).toBe(1);
  });

  it('moves a column whose wanted place is above the window down so its first plate is whole', () => {
    const out = placePlates(three(80, 0), W, H, win);
    expect(out[0]!.y - 24).toBeGreaterThanOrEqual(2);
  });

  it('returns the places in the order of items', () => {
    const items = [item(5, [250, 400, 280, 430]), ...three(80, 100)];
    expect(placePlates(items, W, H, win).map((p) => p.n)).toEqual([5, 1, 2, 3]);
  });
});

describe('no two targets share ground', () => {
  it('keeps the 48 x 48 squares of a column and a single ring apart', () => {
    const out = placePlates([...three(80, 200), item(9, [250, 100, 290, 150])], W, H, win);
    expect(out).toHaveLength(4);
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        const a = out[i]!;
        const b = out[j]!;
        const overlap = Math.abs(a.x - b.x) < 48 && Math.abs(a.y - b.y) < 48;
        expect(overlap).toBe(false);
      }
    }
  });
});

const render = (items: RingItem[], extra = {}) =>
  renderToStaticMarkup(createElement('svg', null, createElement(Rings, { items, imgW: W, imgH: H, growPx: 4, bounds: { left: 0, top: 0, right: W, bottom: H }, ...extra })));

describe('Rings markup', () => {
  it('draws a dashed white plate for cannot and a red one otherwise', () => {
    const cannot = render([item(7, [150, 200, 210, 280], { cannot: true })]);
    expect(cannot).toContain('stroke-dasharray="5 3"');
    expect(cannot).not.toContain('pu-f-pen');
    expect(cannot).toContain('data-cannot');
    const plain = render([item(7, [150, 200, 210, 280])]);
    expect(plain).toContain('pu-f-pen');
    expect(plain).not.toContain('data-cannot');
    expect(plain).not.toContain('stroke-dasharray');
  });

  it('gives each plate a 48 x 48 hit rect and its aria-label', () => {
    const html = render([item(3, [100, 100, 150, 160]), item(19, [200, 300, 260, 380])]);
    expect(html.match(/class="pu-hit"[^>]*width="48" height="48"/g)).toHaveLength(2);
    expect(html).toContain('aria-label="3, Column B3, Not built"');
    expect(html).toContain('aria-label="19, Column B3, Not built"');
  });

  it('draws three polygons and a mask for each ring', () => {
    const html = render([item(3, [100, 100, 150, 160])]);
    expect(html.match(/<polygon class="pu-ring/g)).toHaveLength(3);
    expect(html).toContain('<mask');
    expect(html).toContain('stroke-width="22"');
    expect(html).toContain('stroke-width="18"');
    expect(html).toContain('stroke-width="12"');
  });

  it('shows a tag in place of the number', () => {
    const html = render([item(1, [100, 100, 150, 160], { plate: 'CH-01' })]);
    expect(html).toContain('>CH-01</text>');
  });
});

describe('AimMark', () => {
  it('draws four line ends centred on the aim', () => {
    const html = renderToStaticMarkup(createElement('svg', null, createElement(AimMark, { at: { x: 800, y: 600 }, imgW: 1600, imgH: 1200 })));
    expect(html).toContain('d="M786 600H814M800 586V614"');
    expect(html).toContain('aria-hidden="true"');
  });
});
