import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { demoProject } from '../../../../shared/demo';
import { jobProject } from '../../../../shared/place/job';
import { SAMPLE_JOB } from '../../../../shared/place/sample';
import type { Project } from '../../../../shared/types';
import { ApiFailure } from '../../lib/api';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';

// The project under test is the one a case names, or a failed fetch.
let shown: Project | ApiFailure = jobProject(SAMPLE_JOB);
vi.mock('../../lib/project', async (original) => ({
  ...(await original<typeof import('../../lib/project')>()),
  useProject: () => (shown instanceof ApiFailure ? { state: 'error', message: shown.message, failure: shown } : { state: 'ready', project: shown }),
}));

const { Sheets } = await import('../Sheets');

function render(projectId: string, project: Project | ApiFailure, lang: UiLanguage = 'en'): string {
  shown = project;
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: h(Sheets, { projectId }) }));
}

const sample = () => render('plant-sample', jobProject(SAMPLE_JOB));
const demo = () => render('shanti-a', demoProject());

describe('the sample job: its floor sheet on the desk', () => {
  const markup = sample();

  it('is one sheet with a list of two', () => {
    expect(markup).toContain('<div class="pr-screen"><div class="page sheets');
    expect(markup.match(/<h1 class="sr">QR sheets<\/h1>/g)).toHaveLength(1);
    expect(markup).toContain('<ul class="sh-list">');
    expect(markup.match(/<li class="sh-one">/g)).toHaveLength(2);
  });

  it('draws F3 as the floor sheet, a link to its unit page, with its caption under it', () => {
    expect(markup).toContain('<a href="/units/plant-sample/F3?from=home" class="sh-go" aria-label="Floor sheet F3 as it prints">');
    expect(markup).toMatch(/<a [^>]*class="sh-go"[^>]*><svg class="fsheet keep[^"]*"[^>]*aria-hidden="true"/);
    expect(markup).toContain('<div class="sh-tb"><span class="sh-mark">F3</span>');
    expect(markup).toContain('<span class="t-title" lang="en">Level 3 plant room</span>');
    expect(markup).toMatch(/class="mk-scale"[^>]*aria-label="Scale 1 to 50"[^>]*>.*<span class="fig">1:50<\/span>/);
  });

  it('puts the plates after the sheets', () => {
    expect(markup.match(/<span class="t-title">Plates<\/span>/g)).toHaveLength(1);
    expect(markup).toContain('class="sh-a4" aria-hidden="true"');
  });
});

describe('the title block and the one key', () => {
  it('names the sheet, the job and the count, and has one inked key, Print', () => {
    const markup = sample();
    expect(markup).toContain('<p class="t1">QR sheets</p><p class="t2">Plant building, sample job</p>');
    expect(markup).toContain('<span class="m" role="img" aria-label="1 sheet">1</span>');
    const act = markup.slice(markup.indexOf('class="tb-act'));
    expect(act.match(/class="key /g)).toHaveLength(1);
    expect(act).toContain('class="key key--ink"');
    expect(act).toContain('pg pg-print');
    expect(act).toContain('<span>Print</span>');
  });
});

describe('the built-in block: five printed pages on the desk', () => {
  const markup = demo();
  const screen = markup.slice(0, markup.indexOf('<div class="pr-print">'));

  it('has five sheets, each a link to its own page round the printed A4', () => {
    expect(screen.match(/<li class="sh-one">/g)).toHaveLength(5);
    for (const id of ['P1', 'P2', 'P3', 'P4', 'D1']) {
      expect(screen).toContain(`<a href="/a/shanti-a/${id}" class="sh-go" aria-label="Sheet ${id} as it prints">`);
    }
    expect(screen.match(/<div class="sh-a4" aria-hidden="true"><div class="sh-a4-page"><section class="a4 qs/g)).toHaveLength(5);
  });

  it('names where each goes and gives a scale to the desk sheet only', () => {
    expect(screen).toContain('front, left corner');
    expect(screen.match(/class="mk-scale"/g)).toHaveLength(1);
    expect(screen).toContain('<span class="fig">1:100</span>');
    expect(markup).toContain('aria-label="5 sheets"');
    expect(markup).not.toContain('Plates');
  });
});

describe('what prints is every page and nothing of the screen', () => {
  it('has the five QR pages, or the floor sheet and the plates, and marks no page as current', () => {
    const d = demo();
    expect(d.slice(d.indexOf('<div class="pr-print">')).match(/<section class="a4 /g)).toHaveLength(5);
    const s = sample();
    const print = s.slice(s.indexOf('<div class="pr-print">'));
    expect(print).toContain('class="a4 a4--land fs"');
    expect(print).toContain('data-sheet="plates"');
    expect(d).not.toContain('data-current');
    expect(s).not.toContain('data-current');
  });
});

describe('in Hindi', () => {
  it('says the title, the key, the room, the names, the count and the job in Hindi', () => {
    const s = render('plant-sample', jobProject(SAMPLE_JOB), 'hi');
    expect(s).toContain('QR शीट');
    expect(s).toContain('<span>प्रिंट</span>');
    expect(s).toContain('<span class="t-title" lang="hi">लेवल 3 प्लांट रूम</span>');
    expect(s).toContain('aria-label="फ़्लोर शीट F3, जैसी छपेगी"');
    expect(s).toContain('स्केल 1:50');
    expect(s).toContain('aria-label="1 शीट"');
    expect(s).toContain('प्लांट बिल्डिंग, सैंपल जॉब');
    const d = render('shanti-a', demoProject(), 'hi');
    expect(d).toContain('सामने, बायाँ कोना');
  });
});

describe('the sentences are gone', () => {
  it('keeps no sentence about printing or the preview and none of the old parts', () => {
    // The printed pages are what prints and keep their own words (S-11): the screen is everything outside them.
    const screenOf = (markup: string) => markup.replace(/<section class="a4[\s\S]*?<\/section>/g, '');
    for (const markup of [sample(), demo(), render('shanti-a', demoProject(), 'hi')].map(screenOf)) {
      for (const gone of ['Print at 100', 'not to scale', 'Print all', 'Print this one', 'Open the model', 'class="pr-row"', 'class="pr-prev', 'class="btn', 'class="hdr"']) expect(markup).not.toContain(gone);
      expect(markup).not.toMatch(/\d sheets<\/h1>/);
    }
  });
});

describe('never reaches a project that is not there', () => {
  it('says so with no way to try again, and offers a retry for a server failure', () => {
    const missing = render('nope', new ApiFailure('No such project.', 404, 'not_found'));
    expect(missing).toContain('Page not found');
    expect(missing).not.toContain('Try again');
    expect(render('nope', new ApiFailure('No such project.', 404, 'not_found'), 'hi')).toContain('पेज नहीं मिला');
    const down = render('nope', new ApiFailure('The server answered 503.', 503, 'error'));
    expect(down).toContain('Try again');
    expect(down).not.toContain('Page not found');
  });
});

afterAll(() => {
  shown = jobProject(SAMPLE_JOB);
});
