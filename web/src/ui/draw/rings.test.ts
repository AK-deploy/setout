import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AimMark } from './AimMark';
import type { Pt } from './picture';
import { Rings } from './RingLayer';
import { perMetre, placePlates, ringGrowPx, ringStrokes, type RingItem } from './rings';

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
    expect(ringStrokes(4)).toEqual({ mask: 8, inkOuter: 20, paper: 16, inkInner: 10 });
  });
});

describe('placePlates', () => {
  it('puts the plate right of a ring in the middle, centred on it', () => {
    const [p] = placePlates([item(1, [150, 200, 210, 280])], W, H, win);
    expect(p!.x).toBeGreaterThan(210 + 10);
    expect(p!.y).toBe(240);
  });

  it('puts it on the left against the right edge', () => {
    const [p] = placePlates([item(1, [290, 200, 350, 280])], W, H, win);
    expect(p!.x).toBeLessThan(290);
    expect(p!.y).toBe(240);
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
    expect(html).toContain('stroke-width="20"');
    expect(html).toContain('stroke-width="16"');
    expect(html).toContain('stroke-width="10"');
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
