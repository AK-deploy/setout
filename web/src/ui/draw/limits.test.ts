import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LineSwatch, PictureCaption } from './PictureCaption';
import { limitLines, ringCaption } from './limits';

const en = (a: string): string => a;
const hi = (_a: string, b: string): string => b;
const view = { focalPx: 1248, atM: 19.2, errorCm: 16.9 };

describe('limitLines', () => {
  it('upload with a figure: the outline line only', () => {
    expect(limitLines({ source: 'upload', scale: view }, en)).toEqual(['Outlines within about 17 cm at 19 m.']);
  });
  it('virtual has no line at all, with or without a scale', () => {
    expect(limitLines({ source: 'virtual', scale: view }, en)).toEqual([]);
    expect(limitLines({ source: 'virtual' }, en)).toEqual([]);
  });
  it('virtual never carries the outline figure or the code distance', () => {
    const lines = limitLines({ source: 'virtual', scale: view, codeDistanceM: 2 }, en);
    expect(lines).toEqual([]);
  });
  it('live with a code distance: the code line only', () => {
    expect(limitLines({ source: 'live', codeDistanceM: 1.6415 }, en)).toEqual(['Code 1.6 m away.']);
  });
  it('live never carries the outline figure', () => {
    expect(limitLines({ source: 'live', scale: view }, en)).toEqual([]);
  });
  it('upload with no figure: no line', () => {
    expect(limitLines({ source: 'upload', scale: { focalPx: 1248, atM: 19.2 } }, en)).toEqual([]);
    expect(limitLines({ source: 'upload' }, en)).toEqual([]);
  });
  it('never says visual check, a simulated site or what is not checked', () => {
    for (const source of ['upload', 'live', 'virtual'] as const) {
      const text = limitLines({ source, scale: view, codeDistanceM: 1.6 }, en).join(' ');
      expect(text).not.toMatch(/Visual check|not a survey|Simulated|drawn by code|not where or how big/);
    }
  });
  it('says the Hindi of the same sentence', () => {
    const lines = limitLines({ source: 'upload', scale: view }, hi);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('17');
    expect(lines[0]).not.toMatch(/Outlines/);
  });
});

describe('ringCaption', () => {
  it('says only what the ring is on a virtual site', () => {
    expect(ringCaption('virtual', view, en)).toBe('Ring: where the drawing puts it.');
    expect(ringCaption('virtual', undefined, hi)).toBe('घेरा: ड्रॉइंग इसे यहाँ रखती है।');
  });
  it('is undefined for a live check and for an upload without errorCm', () => {
    expect(ringCaption('upload', { focalPx: 1248, atM: 19.2 }, en)).toBeUndefined();
    expect(ringCaption('upload', undefined, en)).toBeUndefined();
    expect(ringCaption('live', view, en)).toBeUndefined();
  });
  it('with 16.9 cm ends within about 17 cm, in both languages', () => {
    expect(ringCaption('upload', view, en)).toMatch(/within about 17 cm\.$/);
    expect(ringCaption('upload', view, hi)).toMatch(/लगभग 17 cm के अंदर।$/);
  });
});

describe('PictureCaption', () => {
  it('renders one list item per line and nothing for no lines', () => {
    expect(renderToStaticMarkup(createElement(PictureCaption, { lines: ['a', 'b'] }))).toBe('<ul class="capband"><li>a</li><li>b</li></ul>');
    expect(renderToStaticMarkup(createElement(PictureCaption, { lines: [] }))).toBe('');
  });
  it('draws the swatches hidden from reading aids', () => {
    expect(renderToStaticMarkup(createElement(LineSwatch, { kind: 'design' }))).toBe('<i class="swatch" aria-hidden="true"></i>');
    expect(renderToStaticMarkup(createElement(LineSwatch, { kind: 'ring' }))).toBe('<i class="swatch swatch--ring" aria-hidden="true"></i>');
  });
});
