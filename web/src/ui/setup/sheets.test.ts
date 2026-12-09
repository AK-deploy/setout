import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { demoProject } from '../../../../shared/demo';
import { jobProject } from '../../../../shared/place/job';
import { SAMPLE_JOB } from '../../../../shared/place/sample';
import type { Project } from '../../../../shared/types';
import { ApiFailure } from '../../lib/api';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';

// The address does not exist in a node test: the page's own query is read as an empty one.
let asked = '';
vi.mock('../../lib/router', async (original) => ({ ...(await original<typeof import('../../lib/router')>()), useQuery: () => new URLSearchParams(asked) }));

// The frame under test: a node test says 'phone' unless a case asks for the wide one.
let frame: 'phone' | 'wide' = 'phone';
vi.mock('../kit', async (original) => ({ ...(await original<typeof import('../kit')>()), useFrame: () => frame }));
// The project under test is the one a case names (the built-in one by default), or a failed fetch.
let shown: Project | ApiFailure = demoProject();
vi.mock('../../lib/project', async (original) => ({
  ...(await original<typeof import('../../lib/project')>()),
  useProject: () => (shown instanceof ApiFailure ? { state: 'error', message: shown.message, failure: shown } : { state: 'ready', project: shown }),
}));

const { Sheets } = await import('../Sheets');
const { countSheets, isLocalHost, pageOf } = await import('./sheet');

const project = demoProject();

function render(lang: UiLanguage = 'en', projectId = 'shanti-a'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: h(Sheets, { projectId }) }));
}

describe('helpers', () => {
  it('knows this computer', () => {
    expect(isLocalHost('127.0.0.1:8913')).toBe(true);
    expect(isLocalHost('localhost:5173')).toBe(true);
    expect(isLocalHost('[::1]:80')).toBe(true);
    expect(isLocalHost('setout.example')).toBe(false);
  });

  it('counts the sheets', () => {
    expect(countSheets(5)).toEqual(['5 sheets', '5 शीट']);
    expect(countSheets(1)[0]).toBe('1 sheet');
    expect(countSheets(1)[1]).toBe('1 शीट');
  });

  it('picks the sheet asked for, else the first', () => {
    expect(pageOf(project.anchors, 'P3')?.id).toBe('P3');
    expect(pageOf(project.anchors, 'nope')).toBe(project.anchors[0]);
    expect(pageOf(project.anchors, null)).toBe(project.anchors[0]);
  });
});

describe('the page for the built-in project', () => {
  it('says what there is to print and prints only the pages', () => {
    const markup = render();
    expect(markup).toContain('5 sheets');
    expect(markup).toContain('Print at 100%, not fit to page.');
    const rows = markup.match(/<a [^>]*class="pr-row"[^>]*>/g) ?? [];
    expect(rows).toHaveLength(5);
    expect(rows.filter((r) => r.includes('aria-current="true"'))).toHaveLength(1);
    expect(rows[0]).toContain('aria-current="true"');
    expect(markup).toContain('front, left corner');
    expect(markup).toContain('On a stand at the site gate, 1.3 m above the ground');
    expect(markup).toContain('The preview is not to scale.');
    expect(markup).toContain('Print all 5');
    expect(markup).toContain('Print this one');
    const print = markup.slice(markup.indexOf('<div class="pr-print"'));
    expect(print.match(/<section class="a4 /g)).toHaveLength(5);
    expect(print.match(/data-current/g)).toHaveLength(1);
  });

  it('says it in Hindi, the rows with what exists in Hindi', () => {
    const markup = render('hi');
    expect(markup).toContain('5 शीट');
    expect(markup).toContain('सामने, बायाँ कोना');
    expect(markup).toContain('साइट गेट पर स्टैंड पर, ज़मीन से 1.3 m ऊपर');
    expect(markup).toContain('प्रीव्यू पैमाने पर नहीं है।');
  });
});

describe('the preview on a laptop', () => {
  /** The box a preview sits in, with the attribute that makes it scale to its column. */
  const fits = (markup: string) => /<div class="pr-fit"[^>]*data-fit=""/.test(markup);

  it('scales the floor sheet to its column on the wide frame, as on the phone', () => {
    shown = jobProject(SAMPLE_JOB);
    asked = 's=F3';
    for (const f of ['phone', 'wide'] as const) {
      frame = f;
      const markup = render('en', 'plant-sample');
      expect(markup).toContain('pr-prev pr-prev--land');
      expect(fits(markup)).toBe(true);
    }
  });

  it('leaves an upright sheet at its size on the wide frame, and scales it on the phone', () => {
    shown = demoProject();
    asked = '';
    frame = 'wide';
    const markup = render();
    expect(markup).toContain('class="pr-prev"');
    expect(fits(markup)).toBe(false);
    frame = 'phone';
    expect(fits(render())).toBe(true);
  });

  it('never reaches a project that is not there: the page says so, with no way to try again', () => {
    shown = new ApiFailure('No such project.', 404, 'not_found');
    const markup = render();
    expect(markup).toContain('Page not found');
    expect(markup).not.toContain('Try again');
    expect(render('hi')).toContain('पेज नहीं मिला');
    shown = new ApiFailure('The server answered 503.', 503, 'error');
    expect(render()).toContain('Try again');
    expect(render()).not.toContain('Page not found');
  });
});

describe('nothing old', () => {
  it('imports no old part and keeps no old words', () => {
    const source = readFileSync(new URL('../Sheets.tsx', import.meta.url), 'utf8');
    expect(source).not.toMatch(/from '\.\/(Stamp|bits)'/);
    for (const old of ['THIS WAY UP', '▲', 'no-print']) expect(source).not.toContain(old);
  });
});

afterAll(() => {
  frame = 'phone';
  shown = demoProject();
  asked = '';
});
