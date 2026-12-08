import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LanguageProvider } from '../../lib/i18n';
import { ScaleBar } from './ScaleBarView';
import { scaleBar, scaleWords } from './scalebar';

const view = { focalPx: 1248, atM: 19.2, errorCm: 16.9 };
const en = (a: string): string => a;
const hi = (_a: string, b: string): string => b;

describe('scaleBar', () => {
  it('gives the 5 m bar on the phone frame', () => {
    const g = scaleBar(view, 900, 360, 360);
    expect(g?.lenM).toBe(5);
    expect(g?.barPx).toBeCloseTo(130, 6);
    expect(g?.stepPx).toBeCloseTo(13, 6);
    expect(g?.at).toBe(19);
    expect(g?.cm).toBe(17);
    expect(g?.errorPx).toBeCloseTo(4.394, 6);
  });

  it('gives 5 m on the wide frame', () => {
    const g = scaleBar(view, 1600, 760, 760);
    expect(g?.lenM).toBe(5);
    expect(g?.barPx).toBeCloseTo(154.4, 1);
  });

  it('never grows past 40% of the frame', () => {
    for (const frameW of [200, 360, 760, 1200]) {
      const g = scaleBar(view, 900, 360, frameW);
      if (g) expect(g.barPx).toBeLessThanOrEqual(0.4 * frameW);
    }
  });

  it('chooses a length under 1 m when close, and keeps one decimal in the distance', () => {
    const g = scaleBar({ focalPx: 1248, atM: 1.4 }, 900, 360, 360);
    expect(g?.lenM).toBeLessThan(1);
    expect(g?.at).toBe(1.4);
  });

  it('has no error figure unless the check carries one', () => {
    const g = scaleBar({ focalPx: 1248, atM: 19.2 }, 900, 360, 360);
    expect(g?.errorPx).toBeUndefined();
    expect(g?.cm).toBeUndefined();
    const sentenceCount = (s: string): number => s.split(/(?<=[.।])\s+/).filter(Boolean).length;
    if (g) {
      expect(sentenceCount(scaleWords(g, en).aria)).toBe(1);
      expect(sentenceCount(scaleWords(g, hi).aria)).toBe(1);
      expect(scaleWords(g, en).err).toBeUndefined();
    }
  });

  it('returns nothing when no length fits', () => {
    expect(scaleBar({ focalPx: 100000, atM: 1 }, 900, 360, 360)).toBeUndefined();
  });

  it('says the words from the vocabulary', () => {
    const g = scaleBar(view, 900, 360, 360);
    expect(g).toBeDefined();
    if (!g) return;
    expect(scaleWords(g, en)).toEqual({
      len: '5 m at 19 m',
      err: '17 cm',
      aria: 'Scale: this bar is 5 m at 19 m away. The small block is the 17 cm the outlines may be off.',
    });
    expect(scaleWords(g, hi).aria.endsWith('जितनी आउटलाइन हट सकती है।')).toBe(true);
  });
});

describe('ScaleBar markup', () => {
  const render = (scale: typeof view | { focalPx: number; atM: number }): string =>
    renderToStaticMarkup(createElement(LanguageProvider, { initial: 'en', children: createElement(ScaleBar, { scale, pictureWidth: 900, imgW: 360, frameW: 360 }) }));

  it('has one svg and scalebar--plain without an error figure', () => {
    const html = render({ focalPx: 1248, atM: 19.2 });
    expect(html.match(/<svg/g)).toHaveLength(1);
    expect(html).toContain('scalebar--plain');
    expect(html.match(/<span/g)).toHaveLength(1);
    expect(html).not.toContain('±');
  });

  it('has two svg and two spans with one', () => {
    const html = render(view);
    expect(html.match(/<svg/g)).toHaveLength(2);
    expect(html.match(/<span/g)).toHaveLength(2);
    expect(html).not.toContain('scalebar--plain');
    expect(html).toContain('data-avoid');
  });
});
