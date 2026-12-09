import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { LanguageProvider } from '../../lib/i18n';

// The address hook reads the browser's location, which a node test does not have.
vi.mock('../../lib/router', async (original) => ({ ...(await original<typeof import('../../lib/router')>()), useQuery: () => new URLSearchParams('') }));

const { NewProject } = await import('../NewProject');

const markup = renderToStaticMarkup(h(LanguageProvider, { initial: 'en', children: h(NewProject) }));

describe('the first screen', () => {
  it('offers the two ways in and the thirteen blank rows', () => {
    expect(markup).toContain('Upload the column layout plan (photo, scan or PDF) or type the values. Sizes in mm.');
    expect(markup).toContain('Upload a drawing');
    expect(markup).toContain('Get a sample drawing');
    expect(markup.match(/class="rd-row form"/g)).toHaveLength(13);
    expect(markup.match(/<input type="text"[^>]*value=""/g)).toHaveLength(13);
  });

  it('says that nothing is saved yet and shows no headline', () => {
    expect(markup).toContain('Nothing is saved until you save.');
    expect(markup).not.toContain('class="rd-head"');
  });

  it('has one h1 all the same: the page\'s name, for a screen reader', () => {
    expect(markup.match(/<h1/g)).toHaveLength(1);
    expect(markup).toContain('<h1 class="rd-title">New project</h1>');
  });

  it('blocks the way on and says which value is missing, without disabling it', () => {
    expect(markup).toMatch(/<button[^>]*aria-disabled="true"[^>]*>Where the QR sheets go<small>Bay widths along the numbered grid<\/small>/);
    expect(markup).not.toMatch(/<button[^>]*\sdisabled/);
  });

  it('holds nothing of the old page', () => {
    for (const old of ['→', 'Sai Heights', 'Fix this', 'Projects made in this browser', 'Download this grid']) expect(markup).not.toContain(old);
  });
});

describe('the files import nothing old', () => {
  const source = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');
  const newProject = source('../NewProject.tsx');
  const reader = source('../DrawingReader.tsx');

  it('imports none of the old parts', () => {
    for (const text of [newProject, reader]) {
      const imports = text.split('\n').filter((line) => line.startsWith('import '));
      for (const old of ['ActionBar', 'Provenance', 'bits', 'Status', 'ModelView']) expect(imports.filter((line) => line.includes(old))).toEqual([]);
    }
  });

  it('heads the second step with the plan\'s title', () => {
    expect(newProject).toContain('<h1 className="pj-title">');
    expect(newProject).not.toContain('<h2 className="pj-title">');
  });

  it('types no middle dot in the reader', () => {
    expect(reader).not.toContain('·');
  });
});
