import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { demoProject } from '../../../../shared/demo';
import type { Lang } from '../../../../shared/words';
import { LanguageProvider } from '../../lib/i18n';
import { SiteSheet, type SiteSheetProps } from './SiteSheet';

const css = readFileSync(new URL('./site.css', import.meta.url), 'utf8');
const page = readFileSync(new URL('../VirtualSite.tsx', import.meta.url), 'utf8');
const project = demoProject();

const base: SiteSheetProps = {
  project,
  spot: 'P1',
  onSpot: () => undefined,
  storey: 'all',
  onStorey: () => undefined,
  phase: 'looking',
  expectedMs: 30000,
  noModel: false,
  unsupported: false,
  scene: createElement('div', { className: 'scene-view' }),
  onTurn: () => undefined,
  onCheck: () => undefined,
  onStop: () => undefined,
  onClosed: () => undefined,
};

const draw = (over: Partial<SiteSheetProps> = {}, lang: Lang = 'en'): string =>
  renderToStaticMarkup(createElement(LanguageProvider, { initial: lang, children: createElement(SiteSheet, { ...base, ...over }) as never }));

/** What a person sees: no tags, no sr spans, no aria-label values. */
const seen = (m: string): string =>
  m
    .replace(/<span class="sr"[^>]*>.*?<\/span>/g, ' ')
    .replace(/<h1 class="sr"[^>]*>.*?<\/h1>/g, ' ')
    .replace(/aria-label="[^"]*"/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;|&amp;/g, '')
    .replace(/\s+/g, ' ')
    .trim();

describe('looking', () => {
  const m = draw();

  it('is one sheet with the scene, the staff and the plan', () => {
    expect(m.startsWith('<div class="page s2">')).toBe(true);
    expect(m).toContain('<h1 class="sr">Virtual site</h1>');
    const field = m.indexOf('<main class="field"');
    const sc = m.indexOf('class="sc"', field);
    const staff = m.indexOf('role="radiogroup"', sc);
    const pic = m.indexOf('class="pic scene"', sc);
    expect(field).toBeGreaterThan(-1);
    expect(sc).toBeGreaterThan(field);
    expect(staff).toBeGreaterThan(sc);
    expect(m).toContain('aria-label="Floors to check"');
    expect(pic).toBeGreaterThan(staff);
    expect(m.indexOf('class="scene-view"', pic)).toBeGreaterThan(pic);
    expect(m.indexOf('class="turn"', pic)).toBeGreaterThan(m.indexOf('class="scene-view"', pic));
  });

  it('holds the plan of stations in the panel', () => {
    const panel = m.indexOf('<section class="panel">');
    expect(panel).toBeGreaterThan(-1);
    const stp = m.indexOf('class="stp"', panel);
    expect(stp).toBeGreaterThan(panel);
    expect(m).toContain('aria-label="Where to stand"');
    for (const n of ['P1, front, left corner', 'P2, front, right corner', 'P3, rear face', 'P4, neighbouring terrace']) expect(m).toContain(`aria-label="${n}"`);
    expect(m.match(/role="radio"/g)?.length).toBeGreaterThanOrEqual(4);
    expect(m).toMatch(/role="radio" aria-checked="true"[^>]*aria-label="P1, front, left corner"/);
  });

  it('reads Virtual site, the job and the station in the title block, with one inked key', () => {
    expect(m).toContain('<p class="t1">Virtual site</p>');
    expect(m).toContain('<p class="t2">Shanti Residency Block A</p>');
    expect(m).not.toContain('·');
    expect(m).toContain('<span class="m" role="img" aria-label="Station P1">P1</span>');
    expect(m).toContain('class="key key--ink"');
    expect(m).toContain('pg-station');
    expect(m).toContain('Check as-built');
    expect(m.match(/class="key/g)?.length).toBe(1);
  });
});

describe('in Hindi', () => {
  it('says the sheet in Hindi', () => {
    const m = draw({}, 'hi');
    for (const s of ['वर्चुअल साइट', 'बने काम की जाँच', 'कहाँ खड़े हों', 'P1, सामने, बायाँ कोना', 'किन मंज़िलों की जाँच', 'स्टेशन P1']) expect(m).toContain(s);
    expect(m).toContain('शांति रेज़िडेंसी ब्लॉक A');
    expect(m).not.toContain('Shanti Residency Block A');
  });
});

describe('while a check runs', () => {
  const m = draw({ phase: 'waiting' });

  it('stands the scene still, makes the staff inert and draws the plumb bob', () => {
    expect(m.startsWith('<div class="page s2 is-wait">')).toBe(true);
    expect(m).toMatch(/inert/);
    expect(m).not.toContain('class="turn"');
    expect(m).not.toContain('class="stp"');
    expect(m).toContain('class="wait" role="status"');
    expect(m).toContain('<span class="sr">Checking</span>');
  });

  it('has one paper key that says Stop and holds no picture', () => {
    expect(m.match(/class="key/g)?.length).toBe(1);
    expect(m).toContain('class="key"');
    expect(m).not.toContain('key--ink');
    const key = m.slice(m.indexOf('class="key"'));
    expect(key.slice(0, key.indexOf('</button>'))).not.toContain('<svg');
    expect(key.slice(0, key.indexOf('</button>'))).toContain('Stop');
    expect(draw({ phase: 'waiting' }, 'hi')).toContain('रोकें');
  });

  it('says the answer is ready when it is', () => {
    expect(draw({ phase: 'done' })).toContain('<span class="sr">Answer ready</span>');
  });
});

describe('what is gone', () => {
  for (const phase of ['looking', 'waiting', 'done'] as const) {
    it(`holds none of the old words while ${phase}`, () => {
      const m = draw({ phase });
      const text = seen(m);
      for (const s of ['planted', 'Drag', 'Change', 'What to check', 'Save this view', 'seconds', ' s.', 'Checks have taken', 'close-up', 'second time']) expect(text).not.toContain(s);
      expect(m).not.toContain('<select');
      expect(m).not.toContain('role="timer"');
      expect(m).not.toContain('role="progressbar"');
      expect(text).not.toMatch(/\d ?s\b/);
      for (const c of ['class="lang"', 'class="hdr"', 'class="foot', 'class="btn']) expect(m).not.toContain(c);
    });
  }
});

describe('the word budget', () => {
  it('shows at most 12 words and no sentence', () => {
    const m = draw();
    const words = seen(m)
      .split(' ')
      .filter((w) => w.length > 1 && !/^[A-Z]{0,3}-?\d[\d.:+\-×]*[A-Za-z]{0,2}$/.test(w));
    expect(words.length).toBeLessThanOrEqual(12);
    const texts = [...m.replace(/<span class="sr"[^>]*>.*?<\/span>/g, '').matchAll(/>([^<]+)</g)].map((x) => x[1]!.trim());
    for (const s of texts) expect(s).not.toMatch(/[.?!]$/);
  });
});

describe('no model', () => {
  it('says the one fixed sentence above the plan and nothing about the picture', () => {
    const m = draw({ noModel: true });
    expect(m).toContain('<p class="notice">No AI model is connected.</p>');
    expect(m.indexOf('class="notice"')).toBeLessThan(m.indexOf('class="stp"'));
    expect(m).not.toContain('will not look');
    expect(draw()).not.toContain('class="notice"');
  });
});

describe('no 3D', () => {
  it('says so as the one heading and offers nothing else', () => {
    const m = draw({ unsupported: true });
    expect(m.match(/<h1/g)?.length).toBe(1);
    expect(m).toContain('This browser cannot show 3D graphics, so the virtual site cannot run here.');
    expect(m).not.toContain('class="key');
    expect(m).not.toContain('role="radiogroup"');
    expect(m).not.toContain('class="stp"');
  });
});

describe('the page itself', () => {
  it('is on the sheet and hands over to the result when the string has closed', () => {
    for (const s of ['PhonePage', 'WidePage', 'useFrame', 'FootBand', 'savePhoto', 'ScopeFields', 'WaitBand', 'capture.css']) expect(page).not.toContain(s);
    for (const s of ['SiteSheet', 'useExpectedCheckMs', "at: 'done'"]) expect(page).toContain(s);
  });
});

describe('the sheet', () => {
  it('is of the new language and has the laptop query as the sheet has it', () => {
    expect(css).not.toMatch(/old-look/i);
    expect(css).not.toContain('#');
    expect(css).not.toContain('--side');
    const queries = [...css.matchAll(/@media\s*([^{]+)\{/g)].map((x) => x[1]!.trim());
    expect(queries).toContain('(min-width: 960px), (orientation: landscape) and (max-height: 540px)');
  });
});
