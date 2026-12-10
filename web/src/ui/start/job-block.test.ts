import { readFileSync } from 'node:fs';
import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { JobBlock, JobGo, JobMark, Places } from './JobBlock';

function render(node: ReactElement, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

/** The opening tag that carries `needle`, whole. */
function tagWith(markup: string, needle: string): string {
  const at = markup.indexOf(needle);
  if (at < 0) return '';
  const start = markup.lastIndexOf('<', at);
  return markup.slice(start, markup.indexOf('>', at) + 1);
}

describe('a job as a title block', () => {
  it('holds its picture and name, then the cell that checks', () => {
    const markup = render(h(JobBlock, { pic: h('i'), name: 'Plant building, sample job' }, h(JobGo, { to: '/units/plant-sample/F3' })));
    expect(markup).toContain(
      '<section class="jobb"><div class="jobb-top"><p class="jobb-id"><span class="jobb-pic"><i></i></span><span class="jobb-name"><span class="t-title">Plant building, sample job</span></span></p>',
    );
    const go = tagWith(markup, 'jobb-go');
    expect(go.startsWith('<a ')).toBe(true);
    expect(go).toContain('class="key jobb-go"');
    expect(go).toContain('href="/units/plant-sample/F3"');
    expect(markup).toContain('pg pg-camera');
    expect(markup).toContain('<span>Check a unit</span>');
  });

  it('says the same in Hindi', () => {
    expect(render(h(JobGo, { to: '/x' }), 'hi')).toContain('<span>यूनिट जाँचें</span>');
  });
});

describe('the lead job, with its room and the inked cell', () => {
  it('is marked lead and carries its room', () => {
    const markup = render(h(JobBlock, { name: 'Plant building, sample job', sub: 'Level 3 plant room', lead: true }, h(JobGo, { to: '/x', ink: true })));
    expect(markup).toContain('class="jobb is-lead"');
    expect(markup).toContain('<span class="t-min">Level 3 plant room</span>');
    expect(markup).toContain('class="key key--ink jobb-go"');
    expect(markup).toContain('<p class="jobb-id">');
    expect(markup).not.toContain('<a class="jobb-id"');
  });
});

describe('an older job: its name cell is a link, its cell the camera alone', () => {
  it('links the name cell', () => {
    const markup = render(h(JobBlock, { name: 'Old job', old: true, to: '/' }));
    expect(markup).toContain('class="jobb jobb--old"');
    const id = tagWith(markup, 'jobb-id');
    expect(id.startsWith('<a ')).toBe(true);
    expect(id).toContain('class="jobb-id"');
    expect(id).toContain('href="/"');
  });

  it('has the camera alone, named Check', () => {
    const markup = render(h(JobGo, { alone: true, to: '/site' }));
    const go = tagWith(markup, 'jobb-go');
    expect(go).toContain('class="key jobb-go jobb-cam"');
    expect(go).toContain('aria-label="Check"');
    expect(markup).toContain('pg pg-camera');
    expect(markup).not.toContain('<span>');
    expect(render(h(JobGo, { alone: true, to: '/site' }), 'hi')).toContain('aria-label="जाँच करें"');
  });
});

describe("a sheet's mark is a named picture", () => {
  it('names the sheet', () => {
    expect(render(h(JobMark, { id: 'F3' }))).toBe('<span class="jobb-mark" role="img" aria-label="Sheet F3">F3</span>');
    expect(render(h(JobMark, { id: 'F3' }), 'hi')).toContain('aria-label="शीट F3"');
  });
});

describe('a row of three places', () => {
  const job = [
    { key: 'sheets', to: '/sheets' },
    { key: 'units', to: '/units' },
    { key: 'records', to: '/records' },
  ] as const;
  const app = [
    { key: 'checks', to: '/checks' },
    { key: 'model', to: '/model' },
    { key: 'settings', to: '/settings' },
  ] as const;

  it('reads the job row in order, pictogram before word', () => {
    const markup = render(h(Places, { kind: 'job', cells: job }));
    expect(markup).toContain('<nav class="cells s1tbl s1tbl--job" aria-label="This job">');
    expect((markup.match(/<a /g) ?? []).length).toBe(3);
    const at = ['pg-qrsheet', 'pg-unit', 'pg-record'].map((n) => markup.indexOf(n));
    expect(at.every((n) => n > -1)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    for (const [pg, word] of [['pg-qrsheet', 'QR sheets'], ['pg-unit', 'Units'], ['pg-record', 'Records']] as const) {
      expect(markup.indexOf(pg)).toBeLessThan(markup.indexOf(`<span>${word}</span>`));
    }
  });

  it('reads the job row in Hindi', () => {
    const markup = render(h(Places, { kind: 'job', cells: job }), 'hi');
    expect(markup).toContain('aria-label="यह जॉब"');
    for (const w of ['QR शीट', 'यूनिट', 'रिकॉर्ड']) expect(markup).toContain(`<span>${w}</span>`);
  });

  it("reads the application's row", () => {
    const en = render(h(Places, { kind: 'app', cells: app }));
    expect(en).toContain('s1tbl--app');
    expect(en).toContain('aria-label="Places"');
    for (const w of ['Checks', '3D model', 'Settings']) expect(en).toContain(`<span>${w}</span>`);
    const hi = render(h(Places, { kind: 'app', cells: app }), 'hi');
    expect(hi).toContain('aria-label="जगहें"');
    for (const w of ['पिछली जाँचें', '3D मॉडल', 'सेटिंग']) expect(hi).toContain(`<span>${w}</span>`);
  });

  it('keeps the row ruled with one place', () => {
    const markup = render(h(Places, { kind: 'job', cells: [job[0]] }));
    expect((markup.match(/<a /g) ?? []).length).toBe(1);
    expect((markup.match(/<span aria-hidden="true"><\/span>/g) ?? []).length).toBe(0);
    expect(markup).toContain('s1tbl--one');
  });
});

describe('every label has at most three words', () => {
  it('holds for the places and the cell', () => {
    const words = ['QR sheets', 'QR शीट', 'Units', 'यूनिट', 'Records', 'रिकॉर्ड', 'Checks', 'पिछली जाँचें', '3D model', '3D मॉडल', 'Settings', 'सेटिंग', 'Check a unit', 'यूनिट जाँचें'];
    for (const w of words) expect(w.split(/\s+/).length).toBeLessThanOrEqual(3);
    const app = render(h(Places, { kind: 'app', cells: [{ key: 'checks', to: '/' }, { key: 'model', to: '/' }, { key: 'settings', to: '/' }] }));
    for (const m of app.matchAll(/<span>([^<]+)<\/span>/g)) expect((m[1] ?? '').split(/\s+/).length).toBeLessThanOrEqual(3);
  });
});

describe('its sheet', () => {
  const css = readFileSync(new URL('./start.css', import.meta.url), 'utf8');
  it('holds the two rules and no bare element selector', () => {
    expect(css).toContain('.jobb-top { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); min-height: 88px; }');
    expect(css).toContain('.s1tbl > * { min-height: 64px;');
    const selectors = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{/g)]
      .map((m) => m[1] ?? '')
      .filter((p) => !p.trim().startsWith('@'))
      .flatMap((p) => p.split(','))
      .map((x) => x.trim())
      .filter(Boolean);
    for (const s of selectors) {
      expect(s.startsWith('html')).toBe(false);
      expect(/^[a-z]/i.test(s)).toBe(false);
    }
  });
});
