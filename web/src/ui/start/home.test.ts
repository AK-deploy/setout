import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import type { OwnProject } from '../../lib/project';

let held: OwnProject[] = [];

vi.mock('../../lib/project', async () => {
  const real = await vi.importActual<typeof import('../../lib/project')>('../../lib/project');
  return { ...real, heldJobs: (): OwnProject[] => held };
});

const { Home } = await import('../Home');

const PLANT: OwnProject = { id: 'plant-sample', name: 'Plant building, sample job' };

function page(lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: h(Home) }));
}

/** The opening tag that carries `needle`, whole. */
function tagWith(markup: string, needle: string, from = 0): string {
  const at = markup.indexOf(needle, from);
  if (at < 0) return '';
  const start = markup.lastIndexOf('<', at);
  return markup.slice(start, markup.indexOf('>', at) + 1);
}

/** The text of a page: tags, aria-label values and the hidden `.sr` elements removed (the wordmark's drawn letters are replaced by its name). */
function textOf(markup: string): string {
  return markup
    .replace(/<(\w+) class="sr">.*?<\/\1>/g, ' ')
    .replace(/<h1 class="wm"[^>]*>.*?<\/h1>/g, ' Setout ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ');
}

/** The seen words (SPEC section 6): text outside `.sr` and `aria-label`, leaving out the tokens that are marks (a sheet or grid reference, a number) and one character. */
function seenWords(markup: string): string[] {
  return textOf(markup)
    .split(' ')
    .filter((s) => s !== '' && !/^([A-Z]\d+|\d+)$/.test(s) && [...s].length > 1);
}

beforeEach(() => {
  held = [];
});

describe('a first visit: the picture is one link to the virtual site', () => {
  const markup = page();

  it('is the start sheet', () => {
    expect(markup).toContain('<div class="page s1">');
  });

  it('holds the picture in one link named by its plate', () => {
    const link = tagWith(markup, 'hero-box');
    expect(link.startsWith('<a ')).toBe(true);
    expect(link).toContain('class="pic hero-box"');
    expect(link).toContain('href="/site"');
    expect(link).toContain('aria-label="19, Virtual site"');
    expect(markup).toMatch(/class="pic hero-box"[^>]*><svg class="hero over keep/);
  });
});

describe('the name is the one heading', () => {
  it('is Setout', () => {
    const markup = page();
    expect(markup.match(/<h1/g)).toHaveLength(1);
    expect(markup).toContain('<h1 class="wm" aria-label="Setout">');
  });
});

describe('the sample job first, its cell on paper', () => {
  const markup = page();
  const job = markup.slice(markup.indexOf('<section class="jobb">'));
  const block = job.slice(0, job.indexOf('</section>'));

  it('comes after the name', () => {
    expect(markup.indexOf('<h1 class="wm"')).toBeGreaterThan(-1);
    expect(markup.indexOf('<section class="jobb">')).toBeGreaterThan(markup.indexOf('<h1 class="wm"'));
  });

  it('holds its floor sheet as a hidden thumbnail, its name and the key that checks', () => {
    const thumb = tagWith(block, 'class="fsheet keep thumb');
    expect(thumb.startsWith('<svg')).toBe(true);
    expect(thumb).toContain('aria-hidden="true"');
    expect(block).toContain('Plant building, sample job');
    const go = tagWith(block, 'jobb-go');
    expect(go).toContain('class="key jobb-go"');
    expect(go).not.toContain('key--ink');
    expect(go).toContain('href="/units/plant-sample/F3?from=home"');
    expect(block).toContain('<span>Check a unit</span>');
  });
});

describe('six places in two ruled rows', () => {
  const markup = page();
  const row = (kind: string): string => {
    const at = markup.indexOf(`s1tbl--${kind}`);
    expect(at, kind).toBeGreaterThan(-1);
    return markup.slice(at, markup.indexOf('</nav>', at));
  };

  it('holds the job in the first row', () => {
    const job = row('job');
    expect(job).toContain('href="/sheets/plant-sample"');
    expect(job).toContain('QR sheets');
    expect(job).toContain('href="/units/plant-sample/F3?from=home"');
    expect(job).toContain('Units');
    expect(job).toContain('href="/records/plant-sample"');
    expect(job).toContain('Records');
  });

  it('holds the application in the second', () => {
    const app = row('app');
    expect(app).toContain('href="/checks"');
    expect(app).toContain('Checks');
    expect(app).toContain('href="/model/shanti-a"');
    expect(app).toContain('3D model');
    expect(app).toContain('href="/privacy"');
    expect(app).toContain('Settings');
  });

  it("puts the job's row first", () => {
    expect(markup.indexOf('s1tbl--job')).toBeLessThan(markup.indexOf('s1tbl--app'));
  });
});

describe('two keys, the virtual site inked and last', () => {
  const markup = page();
  const foot = markup.slice(markup.lastIndexOf('<footer'));

  it('has no info row', () => {
    expect(foot).not.toContain('tb-info');
    expect(foot).toContain('tb-act');
  });

  it('holds New project on paper, then Virtual site inked', () => {
    const act = foot.slice(foot.indexOf('tb-act'));
    const fresh = tagWith(act, 'href="/new"');
    expect(fresh).toContain('class="key"');
    const site = tagWith(act, 'href="/site"');
    expect(site).toContain('class="key key--ink"');
    expect(act.indexOf('href="/new"')).toBeLessThan(act.indexOf('href="/site"'));
    expect(act).toContain('pg pg-sheet-new');
    expect(act).toContain('<span>New project</span>');
    expect(act).toContain('pg pg-station');
    expect(act).toContain('<span>Virtual site</span>');
  });

  it('inks one key on the page', () => {
    expect(markup.match(/key--ink/g)).toHaveLength(1);
  });
});

describe("the laptop's key plan is decoration", () => {
  it('is hidden from a screen reader', () => {
    const markup = page();
    const at = markup.indexOf('<div class="s1-kp">');
    expect(at).toBeGreaterThan(-1);
    const plan = tagWith(markup, 'class="kp keyplan', at);
    expect(plan.startsWith('<svg')).toBe(true);
    expect(plan).toContain('aria-hidden="true"');
  });
});

describe('in Hindi', () => {
  const markup = page('hi');
  it('says the words in Hindi', () => {
    for (const s of ['प्लांट बिल्डिंग, सैंपल जॉब', 'यूनिट जाँचें', 'QR शीट', 'यूनिट', 'रिकॉर्ड', 'पिछली जाँचें', '3D मॉडल', 'सेटिंग', 'नया प्रोजेक्ट', 'वर्चुअल साइट']) {
      expect(markup, s).toContain(s);
    }
    expect(tagWith(markup, 'hero-box')).toContain('aria-label="19, वर्चुअल साइट"');
  });
});

describe('no sentence and none of the old words', () => {
  for (const lang of ['en', 'hi'] as const) {
    const markup = page(lang);
    it(`says no sentence (${lang})`, () => {
      const text = textOf(markup).replace(/Plant building, sample job|प्लांट बिल्डिंग, सैंपल जॉब/g, ' ');
      expect(text).not.toMatch(/[.।?!]/);
    });
  }

  it('has none of the old words or parts', () => {
    const markup = page();
    for (const s of ['Check what is built', 'Scan the QR sheet', 'Try the virtual site', 'Start from a drawing', 'Planned units', 'Projects made in this browser', 'No AI model', 'class="lang"', 'class="hdr"', 'class="btn', '<details']) {
      expect(markup, s).not.toContain(s);
    }
  });
});

describe('the word budget of a first visit', () => {
  it('is at most 24 words in English', () => {
    expect(seenWords(page()).length).toBeLessThanOrEqual(24);
  });
  it('is at most 28 words in Hindi', () => {
    expect(seenWords(page('hi')).length).toBeLessThanOrEqual(28);
  });
});

describe('a phone that holds jobs gets the returning page', () => {
  it('shows it in place of the picture', () => {
    held = [PLANT];
    const markup = page();
    expect(markup).toContain('<div class="page s1r">');
    expect(markup).not.toContain('hero');
  });
});

describe('the start page loads no 3D code and asks the server nothing', () => {
  const source = readFileSync(new URL('../Home.tsx', import.meta.url), 'utf8');
  it('imports none of it', () => {
    for (const s of ['three', 'SitePicture', 'lazy(', 'api.', 'health']) {
      expect(source, s).not.toContain(s);
    }
  });
});
