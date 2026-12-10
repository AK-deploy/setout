import { readFileSync } from 'node:fs';
import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { demoProject } from '../../../../shared/demo';
import { SAMPLE_VIEWS } from '../../check/samples';
import { shotPage } from '../draw/testing/shot';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { PhotoCheck } from './PhotoCheck';

const read = (name: string): string => readFileSync(new URL(name, import.meta.url), 'utf8');

function render(node: ReactElement, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

const count = (markup: string, needle: string): number => markup.split(needle).length - 1;

describe('check a photo, choosing', () => {
  const project = demoProject();
  const page = (p = project, lang: UiLanguage = 'en') => render(h(PhotoCheck, { project: p }), lang);

  it('asks for a photo and offers the four sample views', () => {
    const markup = page();
    shotPage('photo-check', markup, ['web/src/styles/system.css', 'web/src/ui/capture/photo.css']);
    expect(markup.startsWith('<div class="page ph">')).toBe(true);
    expect(count(markup, '<h1 class="t-answer ph-h">Check a photo</h1>')).toBe(1);
    expect(count(markup, '<h1')).toBe(1);
    expect(markup).toMatch(/<h2[^>]*>Virtual site<\/h2>/);
    const views = markup.slice(markup.indexOf('class="ph-views"'), markup.indexOf('</ul>', markup.indexOf('class="ph-views"')));
    expect(count(views, '<li><button type="button"')).toBe(4);
    expect(count(views, '<img')).toBe(4);
    const names = [...views.matchAll(/<span class="t-title">([^<]*)<\/span><span class="t-min">([^<]*)<\/span>/g)];
    expect(names.map((m) => m[1])).toEqual(['P1', 'P2', 'P3', 'P4']);
    expect(names[0]![2]).toBe('front, left corner');
    expect(names[3]![2]).toContain('neighbouring terrace');
    const foot = markup.slice(markup.indexOf('<footer class="tb"'));
    expect(foot).toContain('Baner, Pune');
    expect(foot).not.toContain('·');
    expect(foot).toContain('<button type="button" class="tb-back"');
    expect(count(foot, 'class="key')).toBe(1);
    expect(foot).toContain('key key--ink');
    expect(foot).toContain('pg-camera');
    expect(foot).toContain('Choose a photo');
    expect(count(markup, 'type="file"')).toBe(1);
    expect(markup).toMatch(/<input[^>]*class="sr"[^>]*type="file"/);
    expect(markup).toContain('accept="image/jpeg,image/png,image/webp"');
  });

  it('what is gone', () => {
    const markup = page();
    for (const s of ['must show', 'Or use a view', 'class="phone"', 'class="hdr"', 'class="lang"', 'class="foot', 'class="btn', 'cap-page']) expect(markup).not.toContain(s);
    const text = markup
      .replace(/<svg[\s\S]*?<\/svg>/g, ' ')
      .replace(/<[^>]*>/g, '\n')
      .split('\n')
      .map((x) => x.trim())
      .filter(Boolean);
    for (const line of text) expect(line.endsWith('.')).toBe(false);
  });

  it('reads in Hindi', () => {
    const markup = page(project, 'hi');
    expect(markup).toContain('फ़ोटो जाँचें');
    expect(markup).toContain('फ़ोटो चुनें');
    expect(markup).toContain('वर्चुअल साइट');
    expect(markup).toContain('सामने, बायाँ कोना');
  });

  it('has no samples for another project', () => {
    const markup = page({ ...project, id: 'another' });
    expect(markup).not.toContain('ph-views');
    expect(markup).not.toContain('Virtual site');
    expect(markup).toContain('Choose a photo');
  });

  it('the four samples are the repository’s files', () => {
    expect(SAMPLE_VIEWS.map((v) => [v.projectId, v.anchorId])).toEqual([
      ['shanti-a', 'P1'],
      ['shanti-a', 'P2'],
      ['shanti-a', 'P3'],
      ['shanti-a', 'P4'],
    ]);
    expect(new Set(SAMPLE_VIEWS.map((v) => v.url)).size).toBe(4);
  });
});

describe('the sheets', () => {
  it('photo.css and scope.css are of the new language', () => {
    for (const name of ['./photo.css', './scope.css']) {
      const css = read(name);
      expect(css).not.toMatch(/old-look/i);
      expect(css).not.toContain('#');
      expect(css).not.toContain('--side');
    }
  });
});
