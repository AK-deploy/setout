import { readFileSync } from 'node:fs';
import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
// hero.ts and Hero.tsx differ only in case: on a case-insensitive disk './Hero' would name hero.ts, so the extension is written out.
// @ts-expect-error TS5097: an import path may not end with .tsx (it names the file exactly)
import { Hero } from './Hero.tsx';
import { HERO_IMAGE, HERO_PEGS, HERO_RING, HERO_SHEET, HERO_STOREYS, HERO_VIEW, heroWindow, pegsShown } from './hero';

function render(node: ReactElement, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

const en = render(h(Hero));
const hi = render(h(Hero), 'hi');

/** The opening tag that carries `needle`, whole. */
function tagWith(markup: string, needle: string): string {
  const at = markup.indexOf(needle);
  if (at < 0) return '';
  return markup.slice(markup.lastIndexOf('<', at), markup.indexOf('>', at) + 1);
}

describe('the picture is named and printed grey', () => {
  it('is one named svg with the grey photograph', () => {
    expect(en).toContain('<svg class="hero over keep" viewBox="84 160 1062 1144" preserveAspectRatio="xMinYMid meet" role="img"');
    expect(en).toMatch(/aria-label="[^"]*number 19: not built\."/);
    expect(hi).toMatch(/aria-label="[^"]*नंबर 19: नहीं बना।"/);
    expect(en.match(/<image class="is-grey"/g)).toHaveLength(1);
    expect(tagWith(en, '<image class="is-grey"')).toContain('width="1600" height="1410"');
  });
});

describe('no word on the picture', () => {
  it('has only the peg numbers and the plate number as text', () => {
    const texts = [...en.matchAll(/<text([^>]*)>([^<]*)<\/text>/g)].map((m) => [m[1], m[2]]);
    expect(texts.map((x) => x[1])).toEqual(['1', '2', '19']);
    expect(texts.filter((x) => /class="pt"/.test(x[0] ?? '')).map((x) => x[1])).toEqual(['1', '2']);
  });
});

describe('drawn in the order of cause', () => {
  const at = (needle: string): number => en.indexOf(needle);
  it('puts ticks, pegs, storeys, ring, plate in that order', () => {
    const order = ['class="find a-appear"', 'class="peg a-appear"', 'class="hull-case a-draw"', 'class="case a-draw"', 'class="hp a-land"'].map(at);
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
  it('gives each its delay', () => {
    expect(tagWith(en, 'class="find a-appear"')).toContain('--d:200ms');
    const pegs = [...en.matchAll(/<g class="peg a-appear" style="([^"]*)"/g)].map((m) => m[1]);
    expect(pegs[0]).toContain('--d:500ms');
    expect(pegs[1]).toContain('--d:570ms');
    const casings = [...en.matchAll(/<path class="hull-case a-draw"[^>]*>/g)].map((m) => m[0]);
    for (const [from, to, ms] of [[0, 4, 1100], [4, 6, 1650], [6, 12, 2200]] as const) {
      for (const c of casings.slice(from, to)) {
        expect(c).toContain(`--d:${ms}ms`);
        expect(c).toContain('--t:480ms');
      }
    }
    const ring = tagWith(en, 'class="case a-draw"');
    expect(ring).toContain('--d:2800ms');
    expect(ring).toContain('--t:400ms');
    expect(tagWith(en, 'class="hp a-land"')).toContain('--d:3200ms');
  });
});

describe('one merged outline a storey, each in an ink casing', () => {
  it('has 12 casings and 12 lines, each casing directly before its line', () => {
    expect(HERO_STOREYS.map((s) => s.paths.length)).toEqual([4, 2, 6]);
    expect(en.match(/class="hull-case/g)).toHaveLength(12);
    expect(en.match(/class="hull /g)).toHaveLength(12);
    const pairs = [...en.matchAll(/<path class="hull-case a-draw"[^>]*><\/path><path class="hull a-draw"[^>]*><\/path>/g)];
    expect(pairs).toHaveLength(12);
    for (const m of pairs) expect(m[0].match(/pathLength="1"/g)).toHaveLength(2);
  });
});

describe('the ring and the plate', () => {
  it('rings B3 and hangs plate 19 off its top right corner', () => {
    const ring = en.slice(en.indexOf('<g class="ring">'));
    expect(ring).toMatch(/<rect class="case a-draw"[^>]*x="871.4" y="347.6" width="63.7" height="207.8" rx="31.8"/);
    expect(ring).toMatch(/<rect class="lite a-draw"[^>]*x="871.4" y="347.6" width="63.7" height="207.8" rx="31.8"/);
    const m = /<g transform="translate\(([\d.]+) ([\d.]+)\)"><g class="fix"><g class="hp a-land"[^>]*>(.*?)<\/g>/.exec(en);
    expect(m).not.toBeNull();
    expect(Number(m?.[1])).toBeCloseTo(935.1, 1);
    expect(Number(m?.[2])).toBeCloseTo(347.6, 1);
    expect(m?.[3]).toContain('<rect x="14" y="-54" width="42" height="40"');
    expect(m?.[3]?.match(/<rect/g)).toHaveLength(1);
  });
});

describe('what a box shows', () => {
  it('fits the phone window from its left edge', () => {
    const win = heroWindow(HERO_VIEW.phone, { width: 360, height: 388 }, false);
    expect(win?.x0).toBe(84);
    expect(win?.k).toBeCloseTo(2.95, 2);
    expect(pegsShown(win)).toEqual([1, 2]);
  });
  it('shows more of the site in a wider box, never a cut bubble', () => {
    const win = heroWindow(HERO_VIEW.phone, { width: 600, height: 640 }, false);
    const shown = pegsShown(win);
    expect(shown.length).toBeGreaterThanOrEqual(2);
    for (const n of shown) {
      const p = HERO_PEGS.find((q) => q.n === n);
      expect((p?.x2 ?? 0) + 18 * (win?.k ?? 0)).toBeLessThanOrEqual(win?.x1 ?? 0);
    }
  });
  it('covers the box on a laptop', () => {
    expect(pegsShown(heroWindow(HERO_VIEW.wide, { width: 828, height: 664 }, true))).toEqual([1, 2, 3, 4]);
  });
  it('has no window before the box is measured', () => {
    expect(heroWindow(HERO_VIEW.phone, { width: 0, height: 388 }, false)).toBeUndefined();
    expect(pegsShown(undefined)).toEqual([1, 2]);
  });
});

describe("the data is the picture's", () => {
  it('lies inside the 1600 by 1410 picture', () => {
    expect(HERO_IMAGE).toEqual({ width: 1600, height: 1410 });
    const inside = (x: number, y: number): boolean => x >= 0 && y >= 0 && x <= HERO_IMAGE.width && y <= HERO_IMAGE.height;
    for (const p of HERO_PEGS) {
      expect(inside(p.x1, p.y1) && inside(p.x2, p.y2)).toBe(true);
    }
    expect(inside(HERO_RING.x, HERO_RING.y) && inside(HERO_RING.x + HERO_RING.w, HERO_RING.y + HERO_RING.h)).toBe(true);
    expect(inside(HERO_SHEET.x0, HERO_SHEET.y0) && inside(HERO_SHEET.x1, HERO_SHEET.y1)).toBe(true);
    expect(HERO_RING.n).toBe(19);
  });
});

describe('its sheet', () => {
  const css = readFileSync(new URL('./hero.css', import.meta.url), 'utf8');
  it('styles the marks with tokens only', () => {
    expect(css).toContain('.hero .fc');
    expect(css).toContain('.hero .pl');
    expect(css).toContain('.hero .hp rect');
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
  });
});
