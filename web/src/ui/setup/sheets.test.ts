import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { demoProject } from '../../../../shared/demo';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';

// The address does not exist in a node test: the page's own query is read as an empty one.
vi.mock('../../lib/router', async (original) => ({ ...(await original<typeof import('../../lib/router')>()), useQuery: () => new URLSearchParams('') }));

const { Sheets } = await import('../Sheets');
const { countSheets, isLocalHost, pageOf } = await import('./sheet');

const project = demoProject();

function render(lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: h(Sheets, { projectId: 'shanti-a' }) }));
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

describe('nothing old', () => {
  it('imports no old part and keeps no old words', () => {
    const source = readFileSync(new URL('../Sheets.tsx', import.meta.url), 'utf8');
    expect(source).not.toMatch(/from '\.\/(Stamp|bits)'/);
    for (const old of ['THIS WAY UP', '▲', 'no-print']) expect(source).not.toContain(old);
  });
});
