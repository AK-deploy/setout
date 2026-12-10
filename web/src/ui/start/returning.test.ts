import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiFailure } from '../../lib/api';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import type { Loaded } from '../../lib/project';

const projects: Record<string, Loaded> = {};

vi.mock('../../lib/project', async () => {
  const real = await vi.importActual<typeof import('../../lib/project')>('../../lib/project');
  return { ...real, useProject: (id: string): Loaded => projects[id] ?? { state: 'loading' } };
});

const { getDemo } = await import('../../lib/project');
const { plantProject } = await import('./jobs');
const { Returning } = await import('./Returning');

const PLANT = { id: 'plant-sample', name: 'Plant building, sample job' };
const SHANTI = { id: 'shanti-a', name: 'Shanti Residency · Block A' };

function page(jobs: { id: string; name: string }[], lang: UiLanguage = 'en'): string {
  const node: ReactElement = h(Returning, { jobs, onChange: () => undefined });
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

function tagWith(markup: string, needle: string, from = 0): string {
  const at = markup.indexOf(needle, from);
  if (at < 0) return '';
  const start = markup.lastIndexOf('<', at);
  return markup.slice(start, markup.indexOf('>', at) + 1);
}

/** The text of a page: tags, aria-label values and the hidden `.sr` elements removed. */
function textOf(markup: string): string {
  return markup
    .replace(/<(\w+) class="sr">.*?<\/\1>/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ');
}

function reset(): void {
  for (const k of Object.keys(projects)) delete projects[k];
  projects['plant-sample'] = { state: 'ready', project: plantProject() };
  projects['shanti-a'] = { state: 'ready', project: getDemo() };
}
reset();
beforeEach(reset);

describe('the latest job is one object', () => {
  const markup = page([PLANT, SHANTI]);

  it('is the page with one hidden heading', () => {
    expect(markup).toContain('<div class="page s1r">');
    expect(markup.match(/<h1 /g)).toHaveLength(1);
    expect(markup).toContain('<h1 class="sr">Setout</h1>');
  });

  it('lays its floor sheet on the board', () => {
    const cover = tagWith(markup, 'class="cover"');
    expect(cover.startsWith('<a ')).toBe(true);
    expect(cover).toContain('href="/units/plant-sample/F3?from=home"');
    expect(cover).toContain('aria-label="Floor sheet F3, Level 3 plant room"');
    expect(markup).toMatch(/class="cover"[^>]*><svg class="fsheet keep/);
  });

  it('then the name, the job, its places, the older job, the application places', () => {
    const at = (s: string, from = 0) => {
      const i = markup.indexOf(s, from);
      expect(i, s).toBeGreaterThan(-1);
      return i;
    };
    const wm = at('<div class="wm-wrap ret-top"><p class="wm"');
    const lead = at('<section class="jobb is-lead">', wm);
    at('<span class="jobb-mark" role="img" aria-label="Sheet F3">F3</span>', lead);
    at('Plant building, sample job', lead);
    at('Level 3 plant room', lead);
    const go = at('jobb-go', lead);
    const goTag = tagWith(markup, 'jobb-go', lead);
    expect(goTag).toContain('class="key key--ink jobb-go"');
    expect(goTag).toContain('href="/units/plant-sample/F3?from=home"');
    expect(markup.slice(go)).toContain('<span>Check a unit</span>');
    const job = at('<nav class="cells s1tbl s1tbl--job"', go);
    const jobRow = markup.slice(job, markup.indexOf('</nav>', job));
    expect(jobRow).toContain('QR sheets');
    expect(jobRow).toContain('Units');
    expect(jobRow).toContain('Records');
    const old = at('<section class="jobb jobb--old">', job);
    const app = at('<nav class="cells s1tbl s1tbl--app"', old);
    const appRow = markup.slice(app, markup.indexOf('</nav>', app));
    expect(appRow).toContain('Checks');
    expect(appRow).toContain('3D model');
    expect(appRow).toContain('href="/model/plant-sample"');
    expect(appRow).toContain('Settings');
  });

  it('inks one key on the page', () => {
    expect(markup.match(/key--ink/g)).toHaveLength(1);
  });
});

describe('the older job', () => {
  const markup = page([PLANT, SHANTI]);
  const old = markup.slice(markup.indexOf('<section class="jobb jobb--old">'));
  const block = old.slice(0, old.indexOf('</section>'));

  it('holds a small key plan, hidden, and a link name cell', () => {
    const kp = tagWith(block, 'class="kp kp-mini');
    expect(kp.startsWith('<svg')).toBe(true);
    expect(kp).toContain('aria-hidden="true"');
    const id = tagWith(block, 'jobb-id');
    expect(id.startsWith('<a ')).toBe(true);
    expect(id).toContain('href="/"');
    expect(block).toContain('Shanti Residency Block A');
    expect(block).toContain('Baner, Pune');
  });

  it('has the camera alone, named Check', () => {
    const go = tagWith(block, 'jobb-go');
    expect(go).toContain('class="key jobb-go jobb-cam"');
    expect(go).toContain('href="/site"');
    expect(go).toContain('aria-label="Check"');
    expect(block.slice(block.indexOf('jobb-go'))).not.toContain('<span>');
  });
});

describe('the title block', () => {
  it('has one paper key and no way back', () => {
    const markup = page([PLANT, SHANTI]);
    const foot = markup.slice(markup.lastIndexOf('<div class="tb'));
    expect(foot).not.toContain('tb-info');
    expect(foot.match(/href="\/new"/g)).toHaveLength(1);
    expect(foot).toContain('pg pg-sheet-new');
    expect(foot).toContain('<span>New project</span>');
    expect(foot).not.toContain('key--ink');
  });
});

describe('a job with no floor sheet leads with its grid', () => {
  const markup = page([SHANTI]);

  it('lies its key plan on the board', () => {
    const cover = tagWith(markup, 'class="cover"');
    expect(cover).toContain('href="/sheets/shanti-a"');
    expect(cover).toContain('aria-label="QR sheets, Shanti Residency Block A"');
    expect(markup).toMatch(/class="cover"[^>]*><svg class="kp keyplan/);
  });

  it('marks P1, inks the camera with its word, and has one place spanning the row', () => {
    const lead = markup.slice(markup.indexOf('<section class="jobb is-lead">'));
    expect(lead).toContain('aria-label="Sheet P1">P1</span>');
    const go = tagWith(lead, 'jobb-go');
    expect(go).toContain('class="key key--ink jobb-go"');
    expect(lead).toContain('<span>Check</span>');
    expect(go).toContain('href="/site"');
    const row = lead.slice(lead.indexOf('<nav class="cells s1tbl s1tbl--job s1tbl--one"'));
    const cells = row.slice(0, row.indexOf('</nav>'));
    expect(cells.match(/<a /g)).toHaveLength(1);
    expect(cells).toContain('QR sheets');
    expect(cells.match(/<span aria-hidden="true"><\/span>/g)).toBeNull();
  });
});

describe('in Hindi', () => {
  const markup = page([PLANT, SHANTI], 'hi');
  it('says the words in Hindi', () => {
    for (const s of ['प्लांट बिल्डिंग, सैंपल जॉब', 'लेवल 3 प्लांट रूम', 'यूनिट जाँचें', 'शांति रेज़िडेंसी ब्लॉक A', 'बाणेर, पुणे', 'नया प्रोजेक्ट']) {
      expect(markup, s).toContain(s);
    }
    expect(tagWith(markup, 'class="cover"')).toContain('aria-label="फ़्लोर शीट F3, लेवल 3 प्लांट रूम"');
  });
});

describe('while a job loads', () => {
  it('stands with its stored name and no key', () => {
    const markup = page([{ id: 'own-1', name: 'Tower C' }]);
    expect(markup).toContain('<div class="cover" aria-busy="true">');
    const lead = markup.slice(markup.indexOf('<section class="jobb is-lead">'));
    expect(lead.slice(0, lead.indexOf('</section>'))).toContain('Tower C');
    expect(markup).not.toContain('jobb-go');
  });
});

describe('a failure', () => {
  it('is said where the sheet would lie, with a way to try again', () => {
    projects['own-1'] = { state: 'error', message: 'x', failure: new ApiFailure('The server failed.', 500, 'error') };
    const markup = page([{ id: 'own-1', name: 'Tower C' }]);
    const cover = markup.slice(markup.indexOf('<div class="cover">'));
    expect(cover).toContain('The server failed.');
    expect(cover).toContain('Try again');
    expect(markup).not.toContain('jobb-go');
  });

  it('shows no cover and no block for a job the server no longer has', () => {
    projects['own-1'] = { state: 'error', message: 'x', failure: new ApiFailure('Not found.', 404, 'not_found') };
    const markup = page([{ id: 'own-1', name: 'Tower C' }]);
    expect(markup).not.toContain('class="cover"');
    expect(markup).not.toContain('jobb');
    expect(markup).not.toContain('Tower C');
  });
});

describe('no sentence, no advertising', () => {
  it.each(['en', 'hi'] as const)('says no sentence in %s', (lang) => {
    const text = textOf(page([PLANT, SHANTI], lang));
    expect(text).not.toContain('.');
    expect(text).not.toContain('।');
    for (const s of ['Check what is built', 'Scan the QR', 'Continue:']) expect(text).not.toContain(s);
  });
});
