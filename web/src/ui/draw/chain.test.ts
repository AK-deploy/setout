import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LanguageProvider } from '../../lib/i18n';
import { chainWords, dimensionChain } from './chain';
import { DimensionChain } from './DimensionChain';

const en = (a: string): string => a;
const hi = (_a: string, b: string): string => b;

describe('dimensionChain', () => {
  it('closes [3600, 4200, 3600] against 11400: four bubbles, height 85, no gap', () => {
    const g = dimensionChain([3600, 4200, 3600], 11400);
    expect(g.state).toBe('closed');
    expect(g.bubbles).toHaveLength(4);
    expect(g.height).toBe(85);
    expect(g.gap).toBeUndefined();
    expect(g.bubbles.map((b) => b.name)).toEqual(['1', '2', '3', '4']);
    expect(g.bubbles.every((b) => b.cy === 13 && b.r === 11)).toBe(true);
    expect(g.line.y1).toBe(76);
    expect(g.total?.line.y1).toBe(46);
  });

  it('stands open and short for [3600, 4200] against 11400, the gap from 7800 to 11400', () => {
    const g = dimensionChain([3600, 4200], 11400);
    expect(g.state).toBe('short');
    expect(g.gap?.size).toBe(3600);
    expect(g.gap?.from).toBe(7800);
    expect(g.gap?.to).toBe(11400);
    const k = (328 - 28) / 11400;
    expect(g.gap?.line.x1).toBeCloseTo(14 + 7800 * k, 1);
    expect(g.gap?.line.x2).toBeCloseTo(14 + 11400 * k, 1);
    expect(g.gap?.line.y1).toBe(76);
    expect(g.gap?.witness).toMatchObject({ y1: 38, y2: 82 });
    expect(g.gap?.figure).toEqual({ x: 14 + 11400 * k, y: 100, anchor: 'end' });
    expect(g.height).toBe(106);
    expect(chainWords(g, en).gap).toBe('3600 short');
    expect(chainWords(g, hi).gap).toBe('3600 कम');
  });

  it('stands open and over for [3600, 4200, 3700] against 11400, gap 100', () => {
    const g = dimensionChain([3600, 4200, 3700], 11400);
    expect(g.state).toBe('over');
    expect(g.gap?.size).toBe(100);
    expect(g.gap?.from).toBe(11400);
    expect(g.gap?.to).toBe(11500);
    expect(chainWords(g, en).gap).toBe('100 over');
    expect(chainWords(g, hi).gap).toBe('100 ज़्यादा');
  });

  it('is plain with no overall: height 57, one dimension line', () => {
    const g = dimensionChain([3600, 4200, 3600]);
    expect(g.state).toBe('plain');
    expect(g.height).toBe(57);
    expect(g.total).toBeUndefined();
    expect(g.gap).toBeUndefined();
    expect(g.line.y1).toBe(48);
    const html = renderToStaticMarkup(createElement(LanguageProvider, { initial: 'en', children: createElement(DimensionChain, { bays: [3600, 4200, 3600] }) }));
    expect(html).toContain('data-state="plain"');
    // the witness lines, the ticks and the chain: every line is a ch-line, and none is the overall's
    expect(html).not.toContain('ch-gap');
  });

  it('closes within the caller\'s sameWithin and not beyond it', () => {
    expect(dimensionChain([3600, 4200, 3599], 11400, { sameWithin: 22.8 }).state).toBe('closed');
    expect(dimensionChain([3600, 4200, 3599], 11400).state).toBe('short');
    expect(dimensionChain([3600, 4200, 3500], 11400, { sameWithin: 22.8 }).state).toBe('short');
  });

  it('names the bubbles A, B, C with letters', () => {
    expect(dimensionChain([3600, 4200, 3600], 11400, { letters: true }).bubbles.map((b) => b.name)).toEqual(['A', 'B', 'C', 'D']);
  });

  it('says the aria of the closed chain', () => {
    const g = dimensionChain([3600, 4200, 3600], 11400);
    expect(chainWords(g, en).aria).toBe('Dimension chain: 3600, 4200, 3600, overall 11400');
    expect(chainWords(g, hi).aria).toBe('नाप की कड़ी: 3600, 4200, 3600, कुल 11400');
    expect(chainWords(dimensionChain([3600, 4200]), en).aria).toBe('Dimension chain: 3600, 4200');
    expect(chainWords(g, en).gap).toBeUndefined();
  });

  it('refuses a figure that is not a number', () => {
    expect(() => dimensionChain([3600, Number.NaN], 11400)).toThrow(RangeError);
    expect(() => dimensionChain([3600], Number.NaN)).toThrow(RangeError);
  });
});

describe('DimensionChain markup', () => {
  const render = (lang: 'en' | 'hi', bays: number[], overall?: number): string =>
    renderToStaticMarkup(createElement(LanguageProvider, { initial: lang, children: createElement(DimensionChain, { bays, overall }) }));

  it('carries data-state and no gap line when closed', () => {
    const html = render('en', [3600, 4200, 3600], 11400);
    expect(html).toContain('class="chain"');
    expect(html).toContain('data-state="closed"');
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Dimension chain: 3600, 4200, 3600, overall 11400"');
    expect(html).not.toContain('ch-gap');
    expect(html.match(/<circle/g)).toHaveLength(4);
  });

  it('carries one ch-gap line and the gap label when open', () => {
    const html = render('en', [3600, 4200], 11400);
    expect(html).toContain('data-state="short"');
    expect(html.match(/class="ch-gap"/g)).toHaveLength(1);
    expect(html).toContain('class="gap"');
    expect(html).toContain('3600 short');
    expect(render('hi', [3600, 4200], 11400)).toContain('3600 कम');
  });
});
