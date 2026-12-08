import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CheckRun, Mark } from '../../../../shared/api';
import { LanguageProvider } from '../../lib/i18n';
import { EVIDENCE_REACH, evidenceWindow } from './evidence';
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
