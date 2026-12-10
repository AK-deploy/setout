import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { demoProject } from '../../../../shared/demo';
import { SAMPLE_VIEWS } from '../../check/samples';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { PhotoCheck } from './PhotoCheck';

function render(node: ReactElement, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

function textOf(markup: string, needle: string): string {
  const at = markup.indexOf(needle);
  if (at < 0) return '';
  const open = markup.indexOf('>', at) + 1;
  const tag = /^<(\w+)/.exec(markup.slice(markup.lastIndexOf('<', at)))?.[1] ?? 'p';
  const close = markup.indexOf(`</${tag}>`, open);
  return markup.slice(open, close).replace(/<[^>]*>/g, '');
}

/** The opening tag that carries `needle`, whole. */
function tagWith(markup: string, needle: string): string {
  const at = markup.indexOf(needle);
  if (at < 0) return '';
  return markup.slice(markup.lastIndexOf('<', at), markup.indexOf('>', at) + 1);
}

const count = (markup: string, needle: string): number => markup.split(needle).length - 1;

describe('check a photo, choosing', () => {
  const project = demoProject();
  const page = (p = project, lang: UiLanguage = 'en') => render(h(PhotoCheck, { project: p }), lang);

  it('asks for a photo and offers the four sample views', () => {
    const markup = page();
    expect(textOf(markup, 'class="answer"')).toBe('Check a photo');
    expect(textOf(markup, 'class="rest"')).toBe('The photo must show one of this project’s sheets.');
    expect(textOf(markup, 'class="hdr-place"')).toBe('Baner, Pune');
    expect(markup).toContain('Or use a view of the virtual site');
    expect(markup).not.toMatch(/Simulated|drawn by code|not a photo/);
    expect(count(markup, '<li><button')).toBe(4);
    const views = markup.slice(markup.indexOf('class="cap-views"'));
    const names = [...views.matchAll(/<span class="name">([^<]*)<\/span><span class="q">([^<]*)<\/span>/g)];
    expect(names.map((m) => m[1])).toEqual(['P1', 'P2', 'P3', 'P4']);
    expect(names[3]![2]).toContain('neighbouring terrace');
    expect(count(markup, '<label class="btn" for=')).toBe(1);
    expect(markup).toContain('>Choose a photo</label>');
    const input = tagWith(markup, 'class="cap-file"');
    expect(input).toContain('type="file"');
    expect(input).toContain('accept="image/jpeg,image/png,image/webp"');
    expect(count(markup, 'type="file"')).toBe(1);
  });

  it('reads in Hindi', () => {
    const markup = page(project, 'hi');
    expect(textOf(markup, 'class="answer"')).toBe('फ़ोटो जाँचें');
    expect(markup).toContain('या वर्चुअल साइट का कोई व्यू लें');
    expect(markup).toContain('>फ़ोटो चुनें</label>');
  });

  it('has no samples for another project', () => {
    const markup = page({ ...project, id: 'another' });
    expect(markup).not.toContain('cap-views');
    expect(markup).not.toContain('Or use a sample view');
    expect(markup).toContain('>Choose a photo</label>');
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
