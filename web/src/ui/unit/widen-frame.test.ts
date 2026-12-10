import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { SAMPLE } from './testing/checks';

const state = vi.hoisted(() => ({
  image: { state: 'ready', url: 'blob:picture' } as { state: 'ready'; url: string } | { state: 'failed'; message: string },
}));
vi.mock('../draw/useRunImage', () => ({ useRunImage: () => state.image }));

import { WidenFrame, widenFit, widenGeometry } from './WidenFrame';

function render(node: ReactElement, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

describe("the mock's own figures", () => {
  const g = widenGeometry(1600, 1200, [590 / 1600, 570 / 1200]);
  it('puts the sheet where the mock draws it', () => {
    const mock = [360, 320, 1240, 790];
    g.sheet.forEach((v, i) => expect(Math.abs(v - mock[i]!)).toBeLessThanOrEqual(2));
    expect(g.sheet).toEqual([361, 321, 1241, 791]);
  });
  it('grows the sheet by 60 for the wide viewfinder and centres the unit box on the aim', () => {
    expect(g.to).toEqual([301, 261, 1301, 851]);
    expect(g.from[2] - g.from[0]).toBe(380);
    expect(g.from[3] - g.from[1]).toBe(260);
    expect((g.from[0] + g.from[2]) / 2).toBe(590);
    expect((g.from[1] + g.from[3]) / 2).toBe(570);
    expect(g.arm).toBe(72);
  });
  it('puts a square code at the sheet\'s lower right', () => {
    const [l, t, r, b] = g.code;
    expect(r - l).toBe(130);
    expect(b - t).toBe(130);
    expect(g.sheet[2] - r).toBeGreaterThan(0);
    expect(g.sheet[2] - r).toBeLessThan(40);
    expect(g.sheet[3] - b).toBeGreaterThan(0);
    expect(g.sheet[3] - b).toBeLessThan(60);
  });
});

describe('the sheet stays in the picture', () => {
  it('is moved in at the top left and keeps its size', () => {
    const g = widenGeometry(1600, 1200, [0.02, 0.02]);
    expect(g.sheet[0]).toBe(32);
    expect(g.sheet[1]).toBe(24);
    expect(g.sheet[2] - g.sheet[0]).toBe(880);
    expect(g.sheet[3] - g.sheet[1]).toBe(470);
  });
  it('is moved in at the lower right', () => {
    const g = widenGeometry(1600, 1200, [0.98, 0.98]);
    expect(g.sheet[2]).toBe(1568);
    expect(g.sheet[3]).toBe(1176);
  });
});

describe('the drawing', () => {
  const EN = 'No floor sheet is in this photo. Step back until the unit and the sheet are both in the frame.';
  const HI = 'इस फ़ोटो में फ़्लोर शीट नहीं है। पीछे हटें, ताकि यूनिट और शीट दोनों फ़्रेम में आएँ।';
  it('is one named picture with the broken sheet and the widening viewfinder', () => {
    state.image = { state: 'ready', url: 'blob:picture' };
    const out = render(h(WidenFrame, { check: SAMPLE.noSheet }));
    expect(out.match(/<svg /g)).toHaveLength(1);
    expect(out).toMatch(/<svg [^>]*class="over keep"/);
    expect(out).toMatch(/role="img"/);
    expect(out).toContain(`aria-label="${EN}"`);
    expect(out.match(/<image/g)).toHaveLength(1);
    const sheet = /<g class="gsh"><path class="gc" d="([^"]+)"><\/path><path class="gs" d="([^"]+)"><\/path><\/g>/.exec(out);
    expect(sheet).not.toBeNull();
    expect(sheet![1]).toBe(sheet![2]);
    expect(out).toContain('<g class="gq">');
    const corners = out.match(/<g class="vfc" style="[^"]*--fx:[^;"]+;[^"]*--fy:[^"]+"><path class="fc" d="[^"]+"><\/path><path class="fl" d="[^"]+"><\/path><\/g>/g);
    expect(corners).toHaveLength(4);
    expect(out.match(/class="vfc"/g)).toHaveLength(4);
    expect(out).not.toMatch(/>[^<]*[A-Za-zऀ-ॿ][^<]*</);
  });
  it('is named in Hindi', () => {
    state.image = { state: 'ready', url: 'blob:picture' };
    expect(render(h(WidenFrame, { check: SAMPLE.noSheet }), 'hi')).toContain(`aria-label="${HI}"`);
  });
});

describe('a photograph that cannot be loaded says so', () => {
  it('shows the sentence in an alert and no image', () => {
    state.image = { state: 'failed', message: 'The picture could not be loaded.' };
    const out = render(h(WidenFrame, { check: SAMPLE.noSheet }));
    expect(out).toMatch(/<p class="notice" role="alert">The picture could not be loaded\.<\/p>/);
    expect(out).not.toContain('<image');
  });
});

describe('the photograph fills the field when the viewfinder still stands in it', () => {
  const g = widenGeometry(1600, 1200, [590 / 1600, 570 / 1200]);
  it('fills a field of the mock shape and keeps the whole picture in a taller or wider one', () => {
    expect(widenFit(1600, 1200, g.to, { width: 360, height: 355 })).toBe('slice');
    expect(widenFit(1600, 1200, g.to, { width: 360, height: 480 })).toBe('meet');
    expect(widenFit(1600, 1200, g.to, { width: 800, height: 400 })).toBe('meet');
    expect(widenFit(1600, 1200, g.to, { width: 0, height: 0 })).toBe('meet');
  });
  it('starts at the top of the field in the markup', () => {
    expect(render(h(WidenFrame, { check: SAMPLE.noSheet }))).toContain('preserveAspectRatio="xMidYMin meet"');
  });
});
