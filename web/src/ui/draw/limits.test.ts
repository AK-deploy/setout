import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LineSwatch, PictureCaption } from './PictureCaption';
import { limitLines, ringCaption } from './limits';

const en = (a: string): string => a;
const hi = (_a: string, b: string): string => b;
const view = { focalPx: 1248, atM: 19.2, errorCm: 16.9 };

describe('limitLines', () => {
  it('upload with a figure, checked: the outline line then the visual line', () => {
    expect(limitLines({ source: 'upload', scale: view, checked: true }, en)).toEqual(['Outlines within about 17 cm at 19 m.', 'Visual check, not a survey.']);
  });
  it('virtual with the photo figure, checked: the three simulated lines in order', () => {
    expect(limitLines({ source: 'virtual', scale: view, photoErrorCm: 16.9, checked: true }, en)).toEqual([
      'Simulated site, drawn by code, not a photo.',
      'Outlines exact. On a photo: about 17 cm at 19 m.',
      'Visual check, not a survey.',
    ]);
  });
  it('virtual with no photo figure gets no placing line', () => {
    expect(limitLines({ source: 'virtual', scale: view, checked: true }, en)).toEqual(['Simulated site, drawn by code, not a photo.', 'Visual check, not a survey.']);
    expect(limitLines({ source: 'virtual', checked: true }, en)).toEqual(['Simulated site, drawn by code, not a photo.', 'Visual check, not a survey.']);
  });
  it('virtual never carries the outline figure or the code distance', () => {
    const lines = limitLines({ source: 'virtual', scale: view, codeDistanceM: 2, checked: true }, en);
    expect(lines.join(' ')).not.toMatch(/17 cm|Code /);
  });
  it('live with a code distance: the code line then the visual line', () => {
    expect(limitLines({ source: 'live', codeDistanceM: 1.6415, checked: true }, en)).toEqual(['Code 1.6 m away.', 'Visual check, not a survey.']);
  });
  it('live never carries the outline figure', () => {
    expect(limitLines({ source: 'live', scale: view, checked: true }, en)).toEqual(['Visual check, not a survey.']);
  });
  it('upload with no figure: the visual line only', () => {
    expect(limitLines({ source: 'upload', scale: { focalPx: 1248, atM: 19.2 }, checked: true }, en)).toEqual(['Visual check, not a survey.']);
    expect(limitLines({ source: 'upload', checked: true }, en)).toEqual(['Visual check, not a survey.']);
  });
  it('not checked on an upload: the outline line only', () => {
    expect(limitLines({ source: 'upload', scale: view, checked: false }, en)).toEqual(['Outlines within about 17 cm at 19 m.']);
  });
  it('extra is appended last', () => {
    expect(limitLines({ source: 'upload', scale: view, checked: true, extra: ['one', 'two'] }, en)).toEqual([
      'Outlines within about 17 cm at 19 m.',
      'Visual check, not a survey.',
      'one',
      'two',
    ]);
  });
  it('says the Hindi of the same sentences', () => {
    const lines = limitLines({ source: 'upload', scale: view, checked: true }, hi);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('17');
    expect(lines[0]).not.toMatch(/Outlines/);
  });
});

describe('ringCaption', () => {
  it('says the ring is exact on a virtual site', () => {
    expect(ringCaption('virtual', view, en)).toBe('Ring: where the drawing puts it. Exact in a simulated view.');
    expect(ringCaption('virtual', undefined, hi)).toBe('घेरा: ड्रॉइंग इसे यहाँ रखती है। बनावटी दृश्य में सटीक।');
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
