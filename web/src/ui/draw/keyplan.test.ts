import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LanguageProvider } from '../../lib/i18n';
import { KeyPlan } from './KeyPlanView';
import { keyPlan, type GridLine, type PlanMark } from './keyplan';
import { shotPage } from './testing/shot';

const gridX: GridLine[] = [
  { name: '1', at: 0 },
  { name: '2', at: 3.6 },
  { name: '3', at: 7.8 },
  { name: '4', at: 11.4 },
];
const gridZ: GridLine[] = [
  { name: 'A', at: 0 },
  { name: 'B', at: 4 },
  { name: 'C', at: 8.5 },
];
const column: PlanMark = { x: 7.685, z: 3.775, w: 0.23, d: 0.45 };
const bay: PlanMark = { x: 3.6, z: 4, w: 4.2, d: 4.5 };
const k150 = 106 / 11.4;

describe('keyPlan at full size', () => {
  const g = keyPlan(gridX, gridZ, column, 150);

  it('has seven lines and seven bubbles, and the scale 106 / 11.4', () => {
    expect(g.small).toBe(false);
    expect(g.lines).toHaveLength(7);
    expect(g.bubbles).toHaveLength(7);
    expect(g.bubbles.every((b) => b.r === 11)).toBe(true);
    expect(g.lines[3]?.x1).toBeCloseTo(31 + 11.4 * k150, 6);
  });

  it('draws a column as a 12 x 12 square centred on line 3 and line B', () => {
    expect(g.mark!.w).toBe(12);
    expect(g.mark!.h).toBe(12);
    expect(g.mark!.x + 6).toBeCloseTo(31 + 7.8 * k150, 6);
    expect(g.mark!.y + 6).toBeCloseTo(31 + 4 * k150, 6);
    expect(g.lines[2]?.x1).toBeCloseTo(g.mark!.x + 6, 6);
    expect(g.lines[5]?.y1).toBeCloseTo(g.mark!.y + 6, 6);
  });

  it('runs the lines from the bubbles to 6 px past the far side', () => {
    const v = g.lines[0]!;
    expect(v.y1).toBe(23);
    expect(v.y2).toBeCloseTo(31 + 8.5 * k150 + 6, 6);
    const h = g.lines[4]!;
    expect(h.x1).toBe(23);
    expect(h.x2).toBeCloseTo(31 + 106 + 6, 6);
  });

  it('draws a slab bay of 4.2 x 4.5 m at its true size', () => {
    const bay = keyPlan(gridX, gridZ, { x: 3.6, z: 4, w: 4.2, d: 4.5 }, 150);
    expect(bay.mark!.w).toBeCloseTo(4.2 * k150, 6);
    expect(bay.mark!.h).toBeCloseTo(4.5 * k150, 6);
  });

  it('has a column mark of 4 by 5 at every grid crossing, 12 for the demo grid', () => {
    expect(g.cols).toHaveLength(12);
    const c = g.cols[0]!;
    expect(c.w).toBe(4);
    expect(c.h).toBe(5);
    expect(c.x + 2).toBeCloseTo(31, 6);
    expect(c.y + 2.5).toBeCloseTo(31, 6);
  });

  it('calls a footprint of a metre each way a bay, and a column or a beam not', () => {
    expect(g.mark!.bay).toBe(false);
    expect(keyPlan(gridX, gridZ, bay, 150).mark!.bay).toBe(true);
    expect(keyPlan(gridX, gridZ, { x: 3.6, z: 8.5 - 0.115, w: 4.2, d: 0.23 }, 150).mark!.bay).toBe(false);
  });

  it('gives no arrow and the reference height without a viewpoint', () => {
    expect(g.arrow).toBeUndefined();
    expect(g.width).toBe(150);
    expect(g.height).toBe(Math.ceil(31 + 8.5 * k150 + 13));
  });

  it('gives no arrow with towards [0, 0]', () => {
    const none = keyPlan(gridX, gridZ, column, 150, { at: [-4.5, 21.5], towards: [0, 0], label: 'P1' });
    expect(none.arrow).toBeUndefined();
    expect(none.height).toBe(g.height);
  });
});

describe('keyPlan at row size', () => {
  const g = keyPlan(gridX, gridZ, column, 44, { at: [-4.5, 21.5], towards: [0.2, -1], label: 'P1' });

  it('has no bubbles and no arrow, a mark at least 10 px wide, and height 36', () => {
    expect(g.small).toBe(true);
    expect(g.bubbles).toHaveLength(0);
    expect(g.arrow).toBeUndefined();
    expect(g.mark!.w).toBeGreaterThanOrEqual(10);
    expect(g.width).toBe(44);
    expect(g.height).toBe(36);
  });

  it('runs the lines across the grid, no further', () => {
    const k = 34 / 11.4;
    expect(g.lines[0]?.y1).toBe(5);
    expect(g.lines[0]?.y2).toBeCloseTo(5 + 8.5 * k, 6);
    expect(g.lines[4]?.x1).toBe(5);
    expect(g.lines[4]?.x2).toBeCloseTo(5 + 11.4 * k, 6);
  });

  it('has a column mark at every crossing at row size too, and no mark without an element', () => {
    expect(g.cols).toHaveLength(12);
    const at56 = keyPlan(gridX, gridZ, column, 56);
    expect(at56.cols).toHaveLength(12);
    const bare = keyPlan(gridX, gridZ, undefined, 64);
    expect(bare.mark).toBeUndefined();
    expect(bare.lines).toHaveLength(7);
    expect(bare.cols).toHaveLength(12);
  });

  describe('at size 56, as the row draws it', () => {
    const at = (mark: PlanMark) => keyPlan(gridX, gridZ, mark, 56);

    it('draws the mark of a 0.3 m column 10 by 10', () => {
      const m = at({ x: 4.35, z: 2.35, w: 0.3, d: 0.3 }).mark!;
      expect(m.w).toBe(10);
      expect(m.h).toBe(10);
    });

    it('draws a column on the last grid line (line C, line 4) wholly inside the drawing', () => {
      const g = at({ x: 11.4 - 0.15, z: 8.5 - 0.15, w: 0.3, d: 0.3 });
      expect(g.mark!.x).toBeGreaterThanOrEqual(0);
      expect(g.mark!.y).toBeGreaterThanOrEqual(0);
      expect(g.mark!.x + g.mark!.w).toBeLessThanOrEqual(g.width);
      expect(g.mark!.y + g.mark!.h).toBeLessThanOrEqual(g.height);
    });

    it("draws a beam's thin side 10", () => {
      const along = at({ x: 3.6, z: 8.5 - 0.115, w: 4.2, d: 0.23 }).mark!;
      expect(along.h).toBe(10);
      expect(along.w).toBeGreaterThan(10);
      const across = at({ x: 7.8 - 0.115, z: 4, w: 0.23, d: 4.5 }).mark!;
      expect(across.w).toBe(10);
      expect(across.h).toBeGreaterThan(10);
    });
  });
});

describe('keyPlan viewpoint', () => {
  it('puts an eye in front and to the left below and left of the grid, pointing up and right', () => {
    const g = keyPlan(gridX, gridZ, column, 150, { at: [-4.5, 21.5], towards: [0.2, -0.98], label: 'P1' });
    const a = g.arrow!;
    expect(a).toBeDefined();
    expect(a.label.text).toBe('P1');
    const gridLeft = 31 + 22;
    const gridBottom = Math.max(...g.lines.map((l) => l.y1)) - 6;
    const [tip, b1, b2] = a.points;
    const cx = (tip[0] + (b1[0] + b2[0]) / 2) / 2;
    const cy = (tip[1] + (b1[1] + b2[1]) / 2) / 2;
    expect(cx).toBeLessThan(gridLeft);
    expect(cy).toBeGreaterThan(gridBottom);
    expect(tip[0]).toBeGreaterThan((b1[0] + b2[0]) / 2);
    expect(tip[1]).toBeLessThan((b1[1] + b2[1]) / 2);
    expect(Math.hypot(tip[0] - (b1[0] + b2[0]) / 2, tip[1] - (b1[1] + b2[1]) / 2)).toBeCloseTo(14, 6);
    expect(Math.hypot(b1[0] - b2[0], b1[1] - b2[1])).toBeCloseTo(10, 6);
    // the whole drawing moved right by 22 px, and grew by that
    expect(g.width).toBe(150 + 22);
    expect(g.bubbles[0]?.cx).toBeCloseTo(31 + 22, 6);
    expect(a.label.anchor).toBe('middle');
    expect(a.label.y).toBeGreaterThan(cy);
    expect(g.height).toBeGreaterThan(Math.ceil(31 + 8.5 * k150 + 13));
    for (const p of a.points) {
      expect(p[0]).toBeGreaterThanOrEqual(0);
      expect(p[1]).toBeLessThanOrEqual(g.height);
    }
  });

  it('moves the drawing down for an eye behind the block, the arrow above the bubbles', () => {
    const g = keyPlan(gridX, gridZ, column, 150, { at: [5, -9], towards: [0, 1], label: 'P2' });
    const a = g.arrow!;
    const top = Math.min(...g.bubbles.map((b) => b.cy - b.r));
    expect(Math.max(...a.points.map((p) => p[1]))).toBeLessThanOrEqual(top + 1);
    expect(Math.min(...a.points.map((p) => p[1]))).toBeGreaterThanOrEqual(0);
    const down = (g.bubbles[0]?.cy ?? 0) - 12;
    expect(down).toBeGreaterThanOrEqual(22);
    expect(g.height).toBe(Math.ceil(31 + 8.5 * k150 + 13) + down);
    expect(a.label.y).toBeLessThan(Math.min(...a.points.map((p) => p[1])));
    // pointing down, towards the block
    expect(a.points[0][1]).toBeGreaterThan(a.points[1][1]);
  });

  it('stands an eye just outside the grid on the frame, clear of the bubbles', () => {
    const g = keyPlan(gridX, gridZ, column, 150, { at: [-0.5, 4], towards: [1, 0], label: 'P3' });
    const bubbleLeft = Math.min(...g.bubbles.map((b) => b.cx - b.r));
    expect(Math.max(...g.arrow!.points.map((p) => p[0]))).toBeLessThanOrEqual(bubbleLeft + 3);
  });

  it('keeps an eye inside the grid where it stands', () => {
    const g = keyPlan(gridX, gridZ, column, 150, { at: [2, 2], towards: [1, 0], label: 'P4' });
    const [tip, b1, b2] = g.arrow!.points;
    expect((tip[0] + (b1[0] + b2[0]) / 2) / 2).toBeCloseTo(31 + 2 * k150, 6);
    expect(g.width).toBe(150);
  });

  it('refuses a grid with no extent', () => {
    expect(() => keyPlan([], gridZ, column)).toThrow(RangeError);
    expect(() => keyPlan([{ name: '1', at: 0 }], gridZ, column)).toThrow(RangeError);
  });
});

describe('KeyPlan markup', () => {
  const render = (lang: 'en' | 'hi', props: Partial<Parameters<typeof KeyPlan>[0]> = {}): string =>
    renderToStaticMarkup(createElement(LanguageProvider, { initial: lang, children: createElement(KeyPlan, { gridX, gridZ, mark: column, grid: 'B3', ...props }) }));

  it('is an image with the label "Key plan: B3"', () => {
    const html = render('en');
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Key plan: B3"');
    expect(html).toContain('class="kp keyplan"');
    expect(html).not.toContain('stroke-dasharray');
    expect(html.match(/<circle/g)).toHaveLength(7);
    expect(html).toContain('class="kp-mark-edge"');
    expect(html).toContain('class="kp-mark"');
  });

  it('says the label in Hindi', () => {
    expect(render('hi')).toContain('aria-label="की-प्लान: B3"');
  });

  it('has no bubbles at row size, with the mini class', () => {
    const html = render('en', { size: 44 });
    expect(html).toContain('class="kp kp-mini keyplan keyplan--small"');
    expect(html).not.toContain('<circle');
    expect(html).not.toContain('stroke-dasharray');
  });

  it('draws the arrow and its label with a viewpoint', () => {
    const html = render('en', { viewpoint: { at: [-4.5, 21.5], towards: [0.2, -0.98], label: 'P1' } });
    expect(html).toContain('class="kp-arrow"');
    expect(html).toContain('>P1</text>');
  });

  it('draws no arrow at row size even with a viewpoint', () => {
    expect(render('en', { size: 44, viewpoint: { at: [-4.5, 21.5], towards: [0.2, -0.98], label: 'P1' } })).not.toContain('kp-arrow');
  });

  it('with plain, the mark is ink and nothing uses the pen token', () => {
    const html = render('en', { plain: true, viewpoint: { at: [-4.5, 21.5], towards: [0.2, -0.98], label: 'P1' } });
    expect(html).toContain('class="kp-mark-plain"');
    expect(html).not.toContain('class="kp-mark"');
    const css = readFileSync(new URL('./draw.css', import.meta.url), 'utf8');
    expect(css).toMatch(/\.kp-mark-plain \{ fill: var\(--ink\); \}/);
    const penRules = css.split('\n').filter((l) => /^\.kp-/.test(l) && l.includes('var(--pen)'));
    expect(penRules).toHaveLength(1);
    expect(penRules[0]).toMatch(/^\.kp-mark \{/);
  });

  it('draws the lines as chain lines and a column mark at every crossing', () => {
    const html = render('en');
    expect(html.match(/class="chain kp-grid"/g)).toHaveLength(7);
    expect(html.match(/class="kp-col"/g)).toHaveLength(12);
    expect(html).toContain('class="bub kp-bubble"');
    expect(html).toContain('class="bubt"');
  });

  it('hatches a slab bay in red pen, and with plain draws no pattern', () => {
    const html = render('en', { mark: bay, grid: 'B3-C4' });
    expect(html.match(/<pattern/g)).toHaveLength(1);
    expect(html).toMatch(/class="kp-mark kp-bay"[^>]*style="fill:url\(#/);
    const plain = render('en', { mark: bay, grid: 'B3-C4', plain: true });
    expect(plain).not.toContain('<pattern');
    expect(plain).toContain('class="kp-mark-plain"');
    expect(render('en')).not.toContain('<pattern');
  });

  it('is hidden from a screen reader when decorative', () => {
    const html = render('en', { decorative: true, size: 66 });
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain('role=');
    expect(html).not.toContain('aria-label=');
  });

  it('takes the whole accessible name as given', () => {
    expect(render('en', { label: 'Key plan: Column B3, seen from P1' })).toContain('aria-label="Key plan: Column B3, seen from P1"');
  });

  it('puts a plate beside the mark at full size only', () => {
    const full = render('en', { size: 300, plate: 19 });
    expect(full.match(/class="kp-plate"/g)).toHaveLength(1);
    expect(full).toContain('>19<');
    expect(render('en', { size: 56, plate: 19 })).not.toContain('kp-plate');
    expect(render('en', { size: 300 })).not.toContain('kp-plate');
  });

  it('draws no mark at all without an element', () => {
    const html = render('en', { mark: undefined, grid: undefined, size: 64, decorative: true });
    expect(html).not.toContain('kp-mark');
    expect(html.match(/class="kp-col"/g)).toHaveLength(12);
  });

  it('has a stylesheet in the lettering face at 1rem, with no colour written', () => {
    const css = readFileSync(new URL('./keyplan.css', import.meta.url), 'utf8');
    expect(css).toMatch(/\.kp \.bubt \{ font: 600 1rem\/1 var\(--f-letter\)/);
    expect(css).toMatch(/\.kp \.kp-vt \{ font: 600 1rem\/1 var\(--f-letter\)/);
    expect(css).toContain('var(--f-letter)');
    expect(css).not.toContain('#');
  });

  it('writes the plans for looking when DRAW_SHOT_DIR is set', () => {
    const view = { at: [-4.5, 21.5] as [number, number], towards: [0.2, -0.98] as [number, number], label: 'P1' };
    const markup =
      render('en', { size: 148, viewpoint: view, label: 'Key plan: Column B3, seen from P1' }) +
      '<div style="display:flex;gap:12px;margin:12px 0">' +
      render('en', { size: 66, decorative: true }) +
      render('en', { size: 66, decorative: true, mark: { x: 3.6, z: 8.5 - 0.115, w: 4.2, d: 0.23 }, grid: 'C2-C3' }) +
      render('en', { size: 66, decorative: true, mark: bay, grid: 'B2-C3' }) +
      '</div>' +
      render('en', { size: 300, plate: 19, mark: bay, grid: 'B2-C3' });
    shotPage('keyplan', markup, ['web/src/ui/draw/draw.css', 'web/src/ui/draw/hatch.css', 'web/src/ui/draw/keyplan.css']);
  });
});
