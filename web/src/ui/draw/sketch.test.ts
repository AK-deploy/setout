import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { jobProject } from '../../../../shared/place/job';
import { SAMPLE_JOB } from '../../../../shared/place/sample';
import type { Anchor } from '../../../../shared/types';
import { LanguageProvider } from '../../lib/i18n';
import { cornerTicks, sightLine, sketchGeometry, SK_D, SK_SHEET } from './sketch';
import { PhoneHandoff, SheetMark, StationSketch } from './StationSketch';
import { shotPage } from './testing/shot';

const project = jobProject(SAMPLE_JOB);
const f3 = project.anchors.find((a) => a.id === 'F3') as Anchor;
const link = 'https://setout.example/a/plant-sample/F3';
const css = readFileSync(new URL('./sketch.css', import.meta.url), 'utf8');
const geo = sketchGeometry([228.5, 150]);
const dist = (a: [number, number], b: [number, number]): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

type Props = Partial<Parameters<typeof StationSketch>[0]>;
const draw = (lang: 'en' | 'hi', props: Props = {}): string =>
  renderToStaticMarkup(
    createElement(LanguageProvider, { initial: lang, children: createElement(StationSketch, { project, anchor: f3, link, stations: true, ...props }) }),
  );
const inLang = (lang: 'en' | 'hi', node: ReturnType<typeof createElement>): string => renderToStaticMarkup(createElement(LanguageProvider, { initial: lang, children: node }));

describe('sketchGeometry', () => {
  it('stands the code, the stations, the lenses, the arc and the tab', () => {
    expect(geo.code).toEqual([244.8, 163.5]);
    expect(geo.s1[0]).toBeLessThan(geo.code[0]);
    expect(geo.s2[0]).toBeGreaterThan(geo.code[0]);
    expect(geo.s1[1]).toBe(geo.s2[1]);
    expect(Math.abs(dist(geo.s1, geo.code) - SK_D)).toBeLessThan(0.2);
    expect(Math.abs(dist(geo.s2, geo.code) - SK_D)).toBeLessThan(0.2);
    expect(Math.abs(geo.code[0] - geo.s1[0] - (geo.s2[0] - geo.code[0]))).toBeLessThan(0.2);
    for (const [s, lens] of [[geo.s1, geo.lens1], [geo.s2, geo.lens2]] as const) {
      expect(dist(s, lens)).toBeCloseTo(66.5, 0);
      const cross = (lens[0] - s[0]) * (geo.code[1] - s[1]) - (lens[1] - s[1]) * (geo.code[0] - s[0]);
      expect(Math.abs(cross) / dist(s, geo.code)).toBeLessThan(0.2);
    }
    expect(Math.abs(dist(geo.arc.from, geo.code) - 188)).toBeLessThan(0.2);
    expect(Math.abs(dist(geo.arc.to, geo.code) - 188)).toBeLessThan(0.2);
    expect(geo.walk).toBe(-44);
    expect(geo.tab).toEqual({ x: 14, y: 224.1 });
  });

  it('turns each phone along its own sight line', () => {
    expect(geo.phone1.turn).toBeGreaterThan(0);
    expect(geo.phone2.turn).toBeLessThan(0);
    expect(geo.phone1.turn).toBeCloseTo(-geo.phone2.turn, 1);
    expect(dist(geo.phone1.at, geo.s1)).toBeCloseTo(46, 0);
  });

  it('keeps every station inside the drawing', () => {
    for (const s of [geo.s1, geo.s2]) {
      for (const [dx, dy] of [[-17, 12], [17, 12], [0, -17]] as [number, number][]) {
        expect(s[0] + dx).toBeGreaterThanOrEqual(0);
        expect(s[0] + dx).toBeLessThanOrEqual(360);
        expect(s[1] + dy).toBeGreaterThanOrEqual(0);
        expect(s[1] + dy).toBeLessThanOrEqual(384);
      }
    }
  });
});

describe('sightLine and cornerTicks', () => {
  it('stops short of the end and never goes backwards', () => {
    expect(sightLine([0, 0], [100, 0])).toEqual({ x1: 0, y1: 0, x2: 84, y2: 0 });
    const none = sightLine([0, 0], [10, 0]);
    expect([none.x2 - none.x1, none.y2 - none.y1]).toEqual([0, 0]);
  });

  it('draws four ticks round a box', () => {
    const d = cornerTicks(0, 0, 100, 50, 10);
    expect(d.startsWith('M0 10V0h10')).toBe(true);
    expect(d.match(/M/g)).toHaveLength(4);
  });
});

describe('StationSketch markup', () => {
  it('without stations the view keeps the board on both sides of the sheet and above and below it', () => {
    const vb = draw('en', { stations: false }).match(/viewBox="([^"]*)"/)?.[1]?.split(' ').map(Number) ?? [];
    const [x = NaN, y = NaN, w = NaN, h = NaN] = vb;
    expect(x).toBeLessThan(SK_SHEET.x);
    expect(x + w).toBeGreaterThan(SK_SHEET.x + 300);
    expect(y).toBeLessThan(SK_SHEET.y);
    expect(y + h).toBeGreaterThan(SK_SHEET.y + 210 * SK_SHEET.scale);
    expect(SK_SHEET.x - x).toBe(14);
    expect(x + w - (SK_SHEET.x + 300)).toBe(14);
  });

  it('draws the sheet and two stations, one solid phone, named in both languages', () => {
    const en = draw('en');
    expect(en).toContain('role="group"');
    expect(en).toContain('aria-label="Sheet F3, stations 1 and 2"');
    expect(draw('hi')).toContain('aria-label="शीट F3, स्टेशन 1 और 2"');
    expect(en).toContain('class="fs-g"');
    expect(en.match(/class="first"/g)).toHaveLength(1);
    expect(en).toContain('aria-label="Floor sheet F3 lying flat. Look at its code from station 1 on the left, then from station 2 on the right."');
    expect(draw('hi')).toContain('aria-label="फ़्लोर शीट F3, सपाट रखी हुई। इसके कोड को पहले बाईं ओर के स्टेशन 1 से, फिर दाईं ओर के स्टेशन 2 से देखें।"');
    expect(en.match(/class="stn"/g)).toHaveLength(2);
    expect(en).toMatch(/class="sn" x="-34" y="2">1</);
    expect(en).toMatch(/class="sn" x="34" y="2">2</);
    expect(en).toContain('class="ray1');
    expect(en).toContain('class="ray2');
    expect(en.match(/class="solid"/g)).toHaveLength(1);
  });

  it('the broken-line phone is the walker: placed at station 1 inside it, once', () => {
    const m = draw('en');
    expect(m.match(/class="walker"/g)).toHaveLength(1);
    expect(m.match(/class="ghost/g)).toHaveLength(1);
    const walker = m.match(/<g class="walker"[^>]*>(.*?)<\/g><\/g>/)?.[0] ?? '';
    expect(walker).toContain('class="ghost a-appear"');
    expect(walker).toContain('--d:1200ms');
    expect(walker).toContain('--a:-44deg');
    const ghostAt = walker.match(/class="ghost a-appear"[^>]*transform="([^"]*)"/)?.[1];
    const solidAt = m.match(/class="solid" transform="([^"]*)"/)?.[1];
    expect(ghostAt).toBe(solidAt);
    expect(ghostAt).toBe(`translate(${geo.phone1.at[0]} ${geo.phone1.at[1]}) rotate(${geo.phone1.turn})`);
  });

  it('at rest the broken-line phone stands at station 2, with no motion class', () => {
    const m = draw('en', { animate: false });
    expect(m).not.toMatch(/class="a-|class="[^"]* a-/);
    expect(m).not.toContain('walker');
    expect(m.match(/class="ghost"/g)).toHaveLength(1);
    expect(m).toContain(`<g class="ghost" transform="translate(${geo.phone2.at[0]} ${geo.phone2.at[1]}) rotate(${geo.phone2.turn})">`);
    expect(m.match(/class="solid"/g)).toHaveLength(1);
  });

  it('sets the motion of the first drawing', () => {
    const m = draw('en');
    expect(m).toMatch(/class="ray1 a-draw" pathLength="1" style="--d:300ms;--t:520ms"/);
    expect(m).toMatch(/class="ray2 a-wipe-u" style="--d:2500ms;--t:420ms"/);
    expect(m).toMatch(/class="arc a-draw" pathLength="1" style="--d:1200ms;--t:1200ms"/);
    expect(m).toContain(`A${geo.arc.r} ${geo.arc.r} 0 0 0`);
  });

  it('is only the sheet when no stations are asked for', () => {
    const m = draw('en', { stations: false });
    expect(m).not.toContain('class="first"');
    expect(m).toContain('aria-label="Sheet F3"');
    expect(draw('hi', { stations: false })).toContain('aria-label="शीट F3"');
  });

  it('draws the Print tab only when it is given', () => {
    const icon = createElement('svg', { width: 28, height: 28 });
    const m = draw('en', { print: { href: '/print', icon } });
    expect(m.match(/<a class="ptab"/g)).toHaveLength(1);
    expect(m).toContain('aria-label="Print this sheet"');
    expect(m).toContain('>Print</text>');
    expect(draw('hi', { print: { href: '/print', icon } })).toContain('aria-label="यह शीट प्रिंट करें"');
    expect(draw('hi', { print: { href: '/print', icon } })).toContain('>प्रिंट</text>');
    expect(draw('en')).not.toContain('ptab');
  });
});

describe('the small parts', () => {
  it('names the mark of the sheet', () => {
    const en = inLang('en', createElement(SheetMark, { id: 'F3' }));
    expect(en).toContain('role="img"');
    expect(en).toContain('aria-label="Sheet F3"');
    expect(en).toContain('>F3<');
    expect(inLang('hi', createElement(SheetMark, { id: 'F3' }))).toContain('aria-label="शीट F3"');
  });

  it('holds one code that hands the page to a phone', () => {
    const en = inLang('en', createElement(PhoneHandoff, { link }));
    expect(en).toContain('class="tophone"');
    expect(en.match(/<svg/g)).toHaveLength(1);
    expect(en).toContain('aria-label="Open on phone: scan this code"');
    expect(inLang('hi', createElement(PhoneHandoff, { link }))).toContain('aria-label="फ़ोन पर खोलें: यह कोड स्कैन करें"');
  });
});

describe('sketch.css', () => {
  it('writes no colour, no endless motion and nothing of the mock', () => {
    expect(css).not.toContain('#');
    expect(css).not.toContain('infinite');
    expect(css).not.toContain('walkvis');
    expect(css).not.toContain('from-home');
    expect(css).not.toMatch(/rgb|hsl/);
  });

  it('has one keyframes, sk-swing, that changes only transform', () => {
    const frames = [...css.matchAll(/@keyframes ([\w-]+)\s*\{(.*)\}\s*(?=\.|\n|$)/g)];
    expect(frames.map((m) => m[1])).toEqual(['sk-swing']);
    const body = css.match(/@keyframes sk-swing \{(.*)\}/)?.[1] ?? '';
    const props = [...body.matchAll(/([\w-]+)\s*:/g)].map((m) => m[1]);
    expect(new Set(props)).toEqual(new Set(['transform']));
  });

  it('draws the arc at the medium weight', () => {
    expect(css).toMatch(/\.sk \.arc \{[^}]*stroke-width: var\(--w2\)/);
  });
});

describe('the look', () => {
  it('writes sketch.html when DRAW_SHOT_DIR is set', () => {
    const markup = draw('en', { animate: false });
    shotPage('sketch', `<div style="background:var(--board)">${markup}</div>`, ['web/src/ui/draw/hatch.css', 'web/src/ui/draw/floor.css', 'web/src/ui/draw/sketch.css']);
    expect(markup).toContain('class="sk fsheet keep"');
  });
});
