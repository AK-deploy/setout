import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CheckRun, Mark } from '../../../../shared/api';
import { LanguageProvider } from '../../lib/i18n';
import { EVIDENCE_REACH, evidenceWindow, pairWindow } from './evidence';
import { EvidencePair } from './EvidencePair';
import { EvidencePicture, SiteDrawingSwitch } from './EvidencePicture';

vi.mock('./useRunImage', () => ({ useRunImage: (path: string | undefined) => ({ state: 'ready', url: `blob:${path}` }) }));

const picture = { width: 1600, height: 1200 };
const box19 = [0.554375, 0.309167, 0.570625, 0.360833] as const;

describe('evidenceWindow', () => {
  it('reaches as far as the model close look', () => {
    expect(EVIDENCE_REACH).toEqual({ scale: 2.4, min: 0.22 });
  });

  it('a small box: the reach is 352 x 264 picture pixels, so the scale is 1 and the box is centred', () => {
    const win = evidenceWindow(picture, box19, 360, 264);
    expect(win.imgW).toBeCloseTo(1600, 6);
    expect(win.imgH).toBeCloseTo(1200, 6);
    expect(win.left).toBe(720);
    expect(win.top).toBe(270);
    expect(win.w).toBe(360);
    expect(win.height).toBe(264);
  });

  it('a tall box: the scale is the lower bound frameW / picture.width', () => {
    const win = evidenceWindow(picture, [0.5, 0.2, 0.55, 0.7], 360, 264);
    expect(win.imgW).toBeCloseTo(360, 6);
    expect(win.imgH).toBeCloseTo(270, 6);
    expect(win.left).toBe(0);
  });

  it('a box in a corner never gives a negative left or top', () => {
    const win = evidenceWindow(picture, [0, 0, 0.02, 0.02], 360, 264);
    expect(win.left).toBe(0);
    expect(win.top).toBe(0);
    const far = evidenceWindow(picture, [0.98, 0.98, 1, 1], 360, 264);
    expect(far.left).toBe(Math.round(far.imgW - 360));
    expect(far.top).toBe(Math.round(far.imgH - 264));
  });

  it('a box as large as the picture: the whole picture fits the frame', () => {
    const win = evidenceWindow(picture, [0, 0, 1, 1], 360, 264);
    expect(win.imgW).toBeCloseTo(360, 6);
    expect(win.imgH).toBeCloseTo(270, 6);
    expect(win.left).toBe(0);
    expect(win.top).toBe(3);
  });

  it('the same inputs give the same window, one registration for both pictures', () => {
    expect(evidenceWindow(picture, box19, 360, 264)).toEqual(evidenceWindow(picture, box19, 360, 264));
  });
});

const page = (node: ReturnType<typeof h>, lang: 'en' | 'hi' = 'en'): string =>
  renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));

describe('SiteDrawingSwitch', () => {
  it('two buttons, exactly one pressed, and the group is named', () => {
    for (const which of ['site', 'drawing'] as const) {
      const markup = page(h(SiteDrawingSwitch, { which, onChange: () => {} }));
      expect(markup.split('<button').length - 1).toBe(2);
      expect(markup.split('aria-pressed="true"').length - 1).toBe(1);
      expect(markup).toContain('aria-label="Evidence picture"');
      expect(markup.indexOf('Site')).toBeLessThan(markup.indexOf('Drawing'));
    }
    expect(page(h(SiteDrawingSwitch, { which: 'site', onChange: () => {} }), 'hi')).toContain('aria-label="सबूत की तस्वीर"');
  });
});

describe('EvidencePicture, wide crop', () => {
  const mark: Mark = { n: 19, elementId: 'E19', box: [...box19], hull: [[0.55, 0.3], [0.58, 0.3], [0.58, 0.37], [0.55, 0.37]], area: 0.001 };
  const run = {
    id: 'r1',
    anchorId: 'P1',
    source: 'upload',
    width: 1600,
    height: 1200,
    images: { photo: '/p', design: '/d' },
    marks: [mark],
    findings: [],
  } as unknown as CheckRun;

  it('one square crop of the picture for the state, its ring and its word', () => {
    const site = page(h(EvidencePicture, { run, n: 19, which: 'site', what: 'Column B3', size: 280 }));
    expect(site).toContain('style="width:280px;height:280px"');
    expect(site).toContain('blob:/p');
    expect(site).not.toContain('blob:/d');
    expect(site).toContain('The site around Column B3, ringed where the drawing puts it.');
    expect(site.split('<polygon').length - 1).toBe(4);
    expect(site).toContain('<span class="draw-crop-tab">Site</span>');
    const drawing = page(h(EvidencePicture, { run, n: 19, which: 'drawing', what: 'Column B3', size: 280 }));
    expect(drawing).toContain('blob:/d');
    expect(drawing).toContain('The drawing from the same spot, Column B3 ringed.');
    expect(drawing).toContain('Drawing</span>');
  });
});

describe('pairWindow', () => {
  const tab = { w: 60, h: 22 };
  const hull: [number, number][] = [[0.5, 0.45], [0.54, 0.45], [0.54, 0.55], [0.5, 0.55]];

  it('the window is cellW by h and the picture is never drawn smaller than the cell', () => {
    for (const [cellW, h] of [[178, 150], [178, 112], [300, 150]] as const) {
      const win = pairWindow(picture, hull, cellW, h, 0, tab);
      expect(win.w).toBe(cellW);
      expect(win.height).toBe(h);
      expect(win.imgW).toBeGreaterThanOrEqual(cellW - 1e-9);
      expect(win.imgH).toBeGreaterThanOrEqual(h - 1e-9);
      expect(win.left).toBeGreaterThanOrEqual(0);
      expect(win.top).toBeGreaterThanOrEqual(0);
      expect(win.left).toBeLessThanOrEqual(Math.ceil(win.imgW - cellW));
      expect(win.top).toBeLessThanOrEqual(Math.ceil(win.imgH - h));
    }
  });

  it('the box grown by the error and the ring reach lies inside the window when it can', () => {
    const errorPx = 6;
    const win = pairWindow(picture, hull, 178, 150, errorPx, tab);
    const s = win.imgW / picture.width;
    const x0 = 0.5 * picture.width * s - errorPx * s - 7 - win.left;
    const x1 = 0.54 * picture.width * s + errorPx * s + 7 - win.left;
    const y0 = 0.45 * picture.height * s - errorPx * s - 7 - win.top;
    const y1 = 0.55 * picture.height * s + errorPx * s + 7 - win.top;
    expect(x0).toBeGreaterThanOrEqual(0);
    expect(y0).toBeGreaterThanOrEqual(0);
    expect(x1).toBeLessThanOrEqual(178);
    expect(y1).toBeLessThanOrEqual(150);
  });

  it('the same inputs give the same window, so the two pictures register', () => {
    expect(pairWindow(picture, hull, 178, 150, 4, tab)).toEqual(pairWindow(picture, hull, 178, 150, 4, tab));
  });

  it('a box in the lower left corner is moved clear of the tab', () => {
    const corner: [number, number][] = [[0.0, 0.8], [0.03, 0.8], [0.03, 0.86], [0.0, 0.86]];
    const near: [number, number][] = [[0.5, 0.5], [0.53, 0.5], [0.53, 0.58], [0.5, 0.58]];
    // a box that sits at the lower left of the window: centred it would lie on the tab's corner; the window moves
    const win = pairWindow(picture, near, 178, 150, 0, { w: 60, h: 22 });
    const s = win.imgW / picture.width;
    const left = 0.5 * picture.width * s - 2 - 7 - win.left;
    const bottom = 0.58 * picture.height * s + 2 + 7 - win.top;
    expect(left < 64 && bottom > 150 - 22 - 4).toBe(false);
    // a box in the picture's own lower left corner: the window stays inside the picture and the ring clears the tab
    const c = pairWindow(picture, corner, 178, 150, 0, tab);
    const sc = c.imgW / picture.width;
    expect(c.left).toBe(0);
    expect(c.top).toBeLessThanOrEqual(Math.round(c.imgH - 150));
    expect(0.86 * picture.height * sc + 2 + 7 - c.top).toBeLessThanOrEqual(150 - 22 - 4 + 1);
  });

  it('a tab moves the window only when the ring would lie on it', () => {
    const moved = pairWindow(picture, [[0.2, 0.7], [0.23, 0.7], [0.23, 0.76], [0.2, 0.76]], 178, 150, 0, { w: 60, h: 22 });
    const free = pairWindow(picture, [[0.2, 0.7], [0.23, 0.7], [0.23, 0.76], [0.2, 0.76]], 178, 150, 0, { w: 0, h: 0 });
    const s = moved.imgW / picture.width;
    const L = 0.2 * picture.width * s - 2 - 7 - moved.left;
    const B = 0.76 * picture.height * s + 2 + 7 - moved.top;
    expect(L < 64 && B > 150 - 22 - 4).toBe(false);
    expect(free.left === moved.left && free.top === moved.top).toBe(false);
  });

  it('h 112 uses the smaller clearance', () => {
    const big: [number, number][] = [[0.3, 0.3], [0.7, 0.3], [0.7, 0.7], [0.3, 0.7]];
    const low = pairWindow(picture, big, 178, 112, 0, tab);
    const tall = pairWindow(picture, big, 178, 150, 0, tab);
    const sLow = low.imgW / picture.width;
    // the box is 640 x 480 picture pixels: the cell leaves 7 + 8 clear at h 112 and 7 + 14 at h 150
    expect(sLow).toBeCloseTo(Math.max(178 / 1600, 112 / 1200, Math.min((178 - 30) / 640, (112 - 30) / 480)), 6);
    expect(tall.imgW / picture.width).toBeCloseTo(Math.max(178 / 1600, 150 / 1200, Math.min((178 - 42) / 640, (150 - 42) / 480)), 6);
  });
});

describe('EvidencePair', () => {
  const mark: Mark = { n: 19, elementId: 'E19', box: [...box19], hull: [[0.55, 0.3], [0.58, 0.3], [0.58, 0.37], [0.55, 0.37]], area: 0.001 };
  const make = (source: 'upload' | 'virtual') =>
    ({ id: 'r1', anchorId: 'P1', source, width: 1600, height: 1200, images: { photo: '/p', design: '/d' }, marks: [mark], findings: [] }) as unknown as CheckRun;

  it('a virtual run: Simulated site and Drawing, named group, no switch and no button', () => {
    const markup = page(h(EvidencePair, { run: make('virtual'), n: 19, what: 'Column B3' }));
    expect(markup).toContain('aria-label="Evidence: the site and the drawing, side by side"');
    expect(markup).toContain('<span class="ev-tab">Simulated site</span>');
    expect(markup).toContain('<span class="ev-tab">Drawing</span>');
    expect(markup).toContain('alt="The simulated site around Column B3');
    expect(markup).toContain('alt="The drawing from the same spot, Column B3 ringed."');
    expect(markup).not.toContain('switch');
    expect(markup).not.toContain('<button');
    expect(markup).toContain('class="pair"');
    expect(markup.split('class="ev"').length - 1).toBe(2);
  });

  it('an upload: the first tab reads Site', () => {
    const markup = page(h(EvidencePair, { run: make('upload'), n: 19, what: 'Column B3' }));
    expect(markup).toContain('<span class="ev-tab">Site</span>');
    expect(markup).toContain('alt="The site around Column B3, ringed where the drawing puts it."');
  });

  it('in Hindi the tabs read बनावटी साइट and ड्रॉइंग', () => {
    const markup = page(h(EvidencePair, { run: make('virtual'), n: 19, what: 'Column B3' }), 'hi');
    expect(markup).toContain('<span class="ev-tab">बनावटी साइट</span>');
    expect(markup).toContain('<span class="ev-tab">ड्रॉइंग</span>');
  });

  it('a finding with no mark renders nothing', () => {
    expect(page(h(EvidencePair, { run: make('upload'), n: 7, what: 'x' }))).toBe('');
  });
});
