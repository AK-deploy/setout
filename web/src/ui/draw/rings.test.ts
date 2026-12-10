import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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

const CSS = readFileSync(new URL('./rings.css', import.meta.url), 'utf8');
const attr = (html: string, re: RegExp): string[] => [...html.matchAll(re)].map((m) => m[1]!);

describe('Rings markup', () => {
  it('draws a broken plate for cannot, a red one for needs a person and a paper one for ok', () => {
    const cannot = render([item(7, [150, 200, 210, 280], { cannot: true })]);
    expect(cannot).toContain('class="pp cj"');
    expect(cannot).toContain('data-cannot');
    const plain = render([item(7, [150, 200, 210, 280])]);
    expect(plain).toContain('class="pp nb"');
    expect(plain).not.toContain('data-cannot');
    expect(plain).not.toContain('stroke-dasharray');
  });

  it('draws a pass as a paper plate with an ink edge and a solid ring', () => {
    const ok = render([item(4, [150, 200, 210, 280], { ok: true })]);
    expect(ok).toContain('class="pp ok"');
    expect(ok).not.toContain('class="pp nb"');
    expect(ok).not.toContain('cj');
    expect(ok).not.toContain('stroke-dasharray');
    expect(CSS).toMatch(/\.pu-plate \.pp\.ok rect \{[^}]*var\(--ink\)/);
  });

  it('draws each plate as one 34 high square with its text, in a link of 48 x 48 that holds no path', () => {
    const html = render([item(3, [100, 100, 150, 160]), item(19, [200, 300, 260, 380], { plate: 'CH-01' })]);
    const links = html.match(/<a class="pu-plate"[\s\S]*?<\/a>/g)!;
    expect(links).toHaveLength(2);
    for (const a of links) {
      expect(a).toMatch(/class="pu-hit"[^>]*width="(48|\d+)" height="48"/);
      expect(a).not.toContain('<path');
      expect(a).not.toContain('rx=');
      expect(a.match(/<rect/g)).toHaveLength(2);
      expect(a).toMatch(/<g class="pp nb"><rect [^>]*height="34"><\/rect><text [^>]*>[^<]+<\/text><\/g>/);
    }
    expect(html.match(/class="pu-hit"[^>]*width="48" height="48"/g)).toHaveLength(1);
    expect(html).toContain('aria-label="3, Column B3, Not built"');
    expect(html).toContain('aria-label="19, Column B3, Not built"');
    expect(html).toContain('>CH-01</text>');
  });

  it('draws the leaders in two passes with the same line', () => {
    const html = render([item(3, [100, 100, 150, 160]), item(19, [200, 300, 260, 380])]);
    const leads = html.match(/<g class="pu-leads">[\s\S]*?<\/g>/)![0];
    const c = attr(leads, /<path class="pl-c"[^>]* d="([^"]+)"/g);
    const l = attr(leads, /<path class="pl-l"[^>]* d="([^"]+)"/g);
    expect(c).toHaveLength(2);
    expect(l).toEqual(c);
    expect(leads.lastIndexOf('class="pl-c"')).toBeLessThan(leads.indexOf('class="pl-l"'));
  });

  it('draws the rings as two groups, every ink casing then every paper line, one mask each', () => {
    const html = render([item(3, [100, 100, 150, 160]), item(19, [200, 300, 260, 380]), item(2, [10, 10, 40, 40], { cannot: true })]);
    const a = html.indexOf('class="ring pu-cases"');
    const b = html.indexOf('class="ring pu-lites"');
    expect(a).toBeGreaterThan(-1);
    expect(b).toBeGreaterThan(a);
    const cases = html.slice(a, b);
    const lites = html.slice(b, html.indexOf('class="pu-leads"'));
    expect(cases.match(/<polygon/g)).toHaveLength(3);
    expect(lites.match(/<polygon/g)).toHaveLength(3);
    expect(html.slice(0, a).match(/<mask/g)).toHaveLength(6);
    expect(html.slice(html.indexOf('class="pu-leads"')).match(/<polygon/g)).toBeNull();
    expect(new Set(attr(cases, /mask="url\(#([^)]+)\)"/g)).size).toBe(3);
    expect(new Set(attr(lites, /mask="url\(#([^)]+)\)"/g)).size).toBe(3);
    expect(html).toContain('stroke-width="22"');
    expect(html).toContain('stroke-width="18"');
    expect(html).not.toMatch(/class="[^"]*\b(case|lite)\b/);
  });

  it('breaks the ring of a cannot item and leaves the others whole', () => {
    const cannot = render([item(2, [150, 200, 210, 280], { cannot: true })]);
    const polys = cannot.match(/<polygon class="pu-ring[^>]*>/g)!.filter((p) => p.includes('data-n'));
    expect(polys).toHaveLength(2);
    for (const p of polys) expect(p).toContain(' cj');
    expect(polys[0]).toContain('stroke-dasharray="16 10"');
    expect(polys[1]).toContain('stroke-dasharray="12 14"');
    const plain = render([item(2, [150, 200, 210, 280])]);
    expect(plain).not.toContain('cj');
    expect(plain).not.toContain('stroke-dasharray');
  });

  it('shows a tag in place of the number', () => {
    const html = render([item(1, [100, 100, 150, 160], { plate: 'CH-01' })]);
    expect(html).toContain('>CH-01</text>');
  });
});

describe('Rings motion', () => {
  const two = [item(19, [100, 100, 150, 160]), item(2, [200, 300, 260, 380], { cannot: true })];
  const one = (html: string, re: RegExp): string => html.match(re)![0];

  it('holds no motion without animate', () => {
    const html = render(two);
    for (const w of ['a-draw', 'a-wipe-r', 'a-land', 'a-appear', 'pathLength']) expect(html).not.toContain(w);
  });

  it('closes the rings 110 ms apart and lands each plate 300 ms after its ring starts', () => {
    const html = render(two, { animate: true });
    const polys19 = html.match(/<polygon class="pu-ring[^>]*data-n="19"[^>]*>/g)!;
    expect(polys19).toHaveLength(2);
    for (const p of polys19) {
      expect(p).toContain('pathLength="1"');
      expect(p).toContain('a-draw');
      expect(p).toContain('--d:300ms');
      expect(p).toContain('--t:340ms');
    }
    const polys2 = html.match(/<polygon class="pu-ring[^>]*data-n="2"[^>]*>/g)!;
    for (const p of polys2) {
      expect(p).toContain('a-wipe-r');
      expect(p).toContain('--d:410ms');
      expect(p).not.toContain('pathLength');
      expect(p).not.toContain('a-draw');
    }
    for (const el of html.match(/<path class="pl-[cl] a-appear"[^>]*data-n="19"[^>]*>/g)!) expect(el).toContain('--d:600ms');
    for (const el of html.match(/<path class="pl-[cl] a-appear"[^>]*data-n="2"[^>]*>/g)!) expect(el).toContain('--d:710ms');
    expect(one(html, /<a class="pu-plate a-land"[^>]*data-n="19"[^>]*>/)).toContain('--d:600ms');
    expect(one(html, /<a class="pu-plate a-land"[^>]*data-n="2"[^>]*>/)).toContain('--d:710ms');
  });

  it('takes a timing of its own', () => {
    const html = render(two, { animate: { at: 2800, step: 0, ring: 400, plate: 400 } });
    const p = html.match(/<polygon class="pu-ring[^>]*data-n="19"[^>]*>/)![0];
    expect(p).toContain('--d:2800ms');
    expect(p).toContain('--t:400ms');
    expect(one(html, /<a class="pu-plate a-land"[^>]*data-n="19"[^>]*>/)).toContain('--d:3200ms');
  });
});

describe('AimMark', () => {
  it('draws a circle of radius 9 and a cross, in a paper casing then red pen', () => {
    const html = renderToStaticMarkup(createElement('svg', null, createElement(AimMark, { at: { x: 800, y: 600 }, imgW: 1600, imgH: 1200 })));
    expect(html.match(/<circle class="aim-(case|pen)" cx="800" cy="600" r="9"/g)).toHaveLength(2);
    expect(html.match(/<path class="aim-(case|pen)" d="M786 600H814M800 586V614"/g)).toHaveLength(2);
    expect(html.indexOf('aim-case')).toBeLessThan(html.indexOf('aim-pen'));
    expect(html).toContain('aria-hidden="true"');
  });
});

describe('rings.css', () => {
  it('names the lettering face and writes no colour', () => {
    expect(CSS).toContain('var(--f-letter)');
    expect(CSS).not.toContain('#');
  });

  it('shows focus as a paper edge on an ink ground and rules the leaders', () => {
    expect(CSS).toMatch(/\.pu-plate:focus-visible \.pu-hit \{[^}]*fill: var\(--ink\)[^}]*stroke: var\(--paper\)/);
    expect(CSS).toContain('.pu-leads .pl-c');
    expect(CSS).toContain('.pu-leads .pl-l');
  });
});

describe('the look of the rings', () => {
  it('writes a picture for looking when DRAW_SHOT_DIR is set', () => {
    const dir = process.env.DRAW_SHOT_DIR;
    if (!dir) return;
    mkdirSync(dir, { recursive: true });
    const items = [
      item(1, [60, 120, 110, 180]),
      item(2, [80, 150, 130, 205], { cannot: true }),
      item(3, [100, 180, 150, 235]),
      item(4, [230, 120, 290, 190], { cannot: true }),
      item(5, [200, 330, 270, 400]),
    ];
    const svg = renderToStaticMarkup(
      createElement(
        'svg',
        { viewBox: `0 0 ${W} ${H}`, width: W, height: H, className: 'pic' },
        createElement(Rings, { items, imgW: W, imgH: H, growPx: 4, bounds: { left: 0, top: 0, right: W, bottom: H } }),
        createElement(AimMark, { at: { x: 180, y: 280 }, imgW: W, imgH: H }),
      ),
    );
    const css = ['./draw.css', './rings.css'].map((f) => readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n');
    const tokens = readFileSync(new URL('../../styles/tokens.css', import.meta.url), 'utf8');
    const html = `<!doctype html><meta charset="utf-8"><style>${tokens}\nbody{margin:0;background:var(--board)}.pic{display:block;background:var(--board)}${css}</style>${svg}`;
    writeFileSync(`${dir}/rings.html`, html);
  });
});
