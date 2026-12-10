import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { demoProject } from '../../../../shared/demo';
import { jobProject } from '../../../../shared/place/job';
import { SAMPLE_JOB } from '../../../../shared/place/sample';
import type { Anchor, Project } from '../../../../shared/types';
import { LanguageProvider } from '../../lib/i18n';
import { shotPage } from '../draw/testing/shot';
import { StartField, StartHead, StartPanel } from './SheetStart';

const plant = jobProject(SAMPLE_JOB);
const demo = demoProject();
const anchorOf = (p: Project, id: string): Anchor => p.anchors.find((a) => a.id === id) as Anchor;
const f3 = anchorOf(plant, 'F3');
const p1 = anchorOf(demo, 'P1');
const d1 = anchorOf(demo, 'D1');
const link = 'https://setout.example/a/plant-sample/F3';

const inLang = (lang: 'en' | 'hi', node: ReactElement): string =>
  renderToStaticMarkup(createElement(LanguageProvider, { initial: lang, children: node }));

type FieldProps = Partial<Parameters<typeof StartField>[0]>;
const field = (lang: 'en' | 'hi', props: FieldProps = {}): string =>
  inLang(
    lang,
    createElement(StartField, { project: plant, anchor: f3, link, calibrated: false, wide: false, print: false, noModel: false, ...props }),
  );
const head = (lang: 'en' | 'hi', anchor: Anchor): string => inLang(lang, createElement(StartHead, { anchor }));

/** The words a person reads: the markup with the names for a screen reader and the svg's own text taken out. */
const visibleText = (html: string): string =>
  html
    .replace(/<(\w+)[^>]*class="sr"[^>]*>.*?<\/\1>/g, '')
    .replace(/ aria-label="[^"]*"/g, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

describe('the head: mark, room, scale', () => {
  it('names a floor sheet by its room, with the scale 1:50', () => {
    const en = head('en', f3);
    expect(en).toContain('<p class="t-mark"');
    expect(en).toContain('aria-label="Sheet F3"');
    expect(en).toMatch(/<p class="t-mark"[^>]*>F3<\/p>/);
    expect(en.match(/<h1/g)).toHaveLength(1);
    expect(en).toMatch(/<h1[^>]*>Level 3 plant room<\/h1>/);
    expect(en).toContain('aria-label="Scale 1 to 50"');
    expect(en).toContain('1:50');
    const hi = head('hi', f3);
    expect(hi).toMatch(/<h1[^>]*>लेवल 3 प्लांट रूम<\/h1>/);
    expect(hi).toContain('aria-label="स्केल 1:50"');
  });

  it('names a sheet on a stand by where it stands, with no scale', () => {
    const en = head('en', p1);
    expect(en).toMatch(/<h1[^>]*>front, left corner<\/h1>/);
    expect(en).not.toContain('mk-scale');
    expect(head('hi', p1)).toMatch(/<h1[^>]*>सामने, बायाँ कोना<\/h1>/);
  });

  it('gives the desk sheet the scale 1:100', () => {
    const en = head('en', d1);
    expect(en).toContain('1:100');
    expect(en).toContain('aria-label="Scale 1 to 100"');
  });
});

describe('first time on a phone: the sketch with its two stations; measured: the sheet alone', () => {
  it('draws the stations only for an unmeasured phone', () => {
    const first = field('en');
    expect(first).toContain('aria-label="Sheet F3, stations 1 and 2"');
    expect(first).toContain('class="first"');
    expect(field('en', { calibrated: true })).not.toContain('class="first"');
    expect(field('en', { wide: true })).not.toContain('class="first"');
  });
});

describe('Print only when asked for', () => {
  it('hangs the tab from the sheet when print is on', () => {
    const on = field('en', { print: true });
    expect(on).toContain('class="ptab"');
    expect(on).toContain('href="/sheets/plant-sample"');
    expect(field('en')).not.toContain('ptab');
  });
});

describe('a structure sheet: where to stand', () => {
  it('draws the plan of the stations, the sheet is the checked one', () => {
    const en = field('en', { project: demo, anchor: p1, link: 'https://setout.example/a/demo/P1' });
    expect(en).toContain('role="radiogroup"');
    expect(en).toContain('aria-label="Where to stand"');
    expect(en.match(/role="radio"/g)).toHaveLength(4);
    expect(en).toMatch(/aria-checked="true"[^>]*aria-label="P1, front, left corner"|aria-label="P1, front, left corner"[^>]*aria-checked="true"/);
    expect(field('hi', { project: demo, anchor: p1 })).toContain('aria-label="कहाँ खड़े हों"');
  });

  it('draws nothing for a sheet with no drawing', () => {
    const html = field('en', { project: demo, anchor: d1 });
    expect(html).toContain('<div class="s6f"></div>');
  });
});

describe('no sentence unless something failed', () => {
  it('holds no letter but the pads and the tab', () => {
    const text = visibleText(field('en', { print: true }));
    expect(text.replace(/Print/, '').replace(/\bP-\d\b/g, '').replace(/[^A-Za-z]/g, '')).toBe('');
    for (const said of ['First time', 'so the camera can', 'Stand about', 'Scan this', 'never leaves', 'On a laptop', 'Measure the camera']) {
      expect(text).not.toContain(said);
    }
    expect(field('en')).not.toContain('role="alert"');
  });

  it('says what a refused camera needs, in an alert', () => {
    const html = field('en', { refusal: 'not_allowed' });
    expect(html).toContain('role="alert"');
    expect(html).toContain('The camera was not allowed.');
    expect(html).toContain('Allow it in the browser’s site settings, then try again.');
  });

  it('says there is no model', () => {
    expect(field('en', { noModel: true })).toContain('No AI model is connected. A check will not look at the picture.');
    expect(field('hi', { noModel: true })).toContain('कोई AI मॉडल नहीं जुड़ा है। जाँच में तस्वीर को कोई नहीं देखेगा।');
  });
});

describe("the laptop's code", () => {
  it('is the sheet code in its frame and says nothing', () => {
    const en = inLang('en', createElement(StartPanel, { link }));
    expect(en).toContain('class="tophone"');
    expect(en).toContain('aria-label="Open on phone: scan this code"');
    expect(visibleText(en)).toBe('');
    expect(inLang('hi', createElement(StartPanel, { link }))).toContain('aria-label="फ़ोन पर खोलें: यह कोड स्कैन करें"');
  });
});

describe('a still page to look at', () => {
  it('writes the page before the camera when DRAW_SHOT_DIR is set', () => {
    const page = (html: string, extra: string): string => `<div class="page s6 go ${extra}"><header class="head">${html}</header>`;
    const markup =
      page(head('en', f3), '') + `<main class="field">${field('en', { print: true })}</main></div>` +
      page(head('en', f3), '') + `<main class="field">${field('en', { calibrated: true })}</main></div>`;
    shotPage('start', markup, [
      'web/src/styles/system.css',
      'web/src/ui/draw/hatch.css',
      'web/src/ui/draw/floor.css',
      'web/src/ui/draw/sketch.css',
      'web/src/ui/capture/cam.css',
    ]);
    expect(markup).toContain('s6');
  });
});
