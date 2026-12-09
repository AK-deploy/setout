import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { demoProject } from '../../../../shared/demo';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { Viewer, pickedFromAddress } from '../Viewer';

vi.mock('../../lib/project', async (original) => {
  const real = await original<typeof import('../../lib/project')>();
  const { ApiFailure } = await import('../../lib/api');
  const failed = (status: number, message: string) => ({ state: 'error' as const, message, failure: new ApiFailure(message, status, 'error') });
  return {
    ...real,
    useProject: (id: string) => {
      if (id === 'gone') return failed(404, 'No such project.');
      if (id === 'broken') return failed(500, 'The server failed.');
      return real.useProject(id);
    },
  };
});
vi.mock('../../lib/router', async (original) => ({ ...(await original<typeof import('../../lib/router')>()), useQuery: () => new URLSearchParams('') }));

function render(lang: UiLanguage = 'en', projectId = 'shanti-a'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: h(Viewer, { projectId }) }));
}

const source = (file: string): string => readFileSync(new URL(file, import.meta.url), 'utf8');

describe('the model is drawn with the kit’s tokens and nothing else', () => {
  it('ModelView holds no colour, no old material and no turning', () => {
    const text = source('../ModelView.tsx');
    expect(text).not.toMatch(/#[0-9a-fA-F]{3,8}(?![\w-])/);
    for (const banned of ['designMaterials', 'MeshLambertMaterial', 'autoRotate']) expect(text).not.toContain(banned);
    expect(text).toContain('paperModel(');
    expect(text).toContain('tokenColours(');
  });

  it('the viewer imports nothing old', () => {
    const text = source('../Viewer.tsx');
    const imports = text.split('\n').filter((line) => line.startsWith('import '));
    for (const old of ['ConfidenceMeter', 'Provenance', 'Status', 'bits']) expect(imports.filter((line) => line.includes(old))).toEqual([]);
    for (const banned of ['KIND_COLOUR', 'STATUS_SCENE', 'Layers']) expect(text).not.toContain(banned);
  });
});

describe('before a tap', () => {
  it('draws no band under the model, the floors and the line to tap, and asks nothing', () => {
    const markup = render();
    expect(markup).not.toContain('capband');
    expect(markup).not.toMatch(/not a photo|Not to scale/);
    const floors = markup.slice(markup.indexOf('class="sh-seg"'));
    const names = [...floors.slice(0, floors.indexOf('</div>')).matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map((m) => m[1]);
    expect(names).toEqual(['All', 'G', '1', '2']);
    expect(markup).toContain('Tap an element on the model to see its schedule data.');
    expect(markup).not.toContain('<footer');
    expect(markup).not.toContain('<input');
    expect(markup).not.toContain('No AI model is connected.');
  });

  it('says it in Hindi', () => {
    const markup = render('hi');
    expect(markup).not.toContain('capband');
    expect(markup).not.toMatch(/फ़ोटो नहीं|स्केल पर नहीं/);
    expect(markup).toContain('सभी');
  });

  it('has one h1 all the same: the page\'s name, for a screen reader', () => {
    const en = render();
    expect(en.match(/<h1/g)).toHaveLength(1);
    expect(en).toContain('<h1 class="sh-title">Model</h1>');
    expect(render('hi')).toContain('<h1 class="sh-title">मॉडल</h1>');
  });
});

describe('the element named in the address', () => {
  const { elements } = demoProject();
  it('is picked by its id', () => {
    expect(pickedFromAddress(elements, 'COL-S0-C2')?.id).toBe('COL-S0-C2');
  });
  it('is not picked when the id is not in the project, or there is none', () => {
    expect(pickedFromAddress(elements, 'NOPE')).toBeUndefined();
    expect(pickedFromAddress(elements, null)).toBeUndefined();
    expect(pickedFromAddress(elements, '')).toBeUndefined();
  });
});

describe('a project that cannot be loaded', () => {
  it('is not found for a 404: the way to the start, no retry', () => {
    const markup = render('en', 'gone');
    expect(markup).toContain('Page not found');
    expect(markup).toContain('Go to the start');
    expect(markup).not.toContain('Try again');
    expect(markup).not.toContain('No such project.');
    expect(render('hi', 'gone')).toContain('पेज नहीं मिला');
  });

  it('keeps the server’s sentence and the retry for any other failure', () => {
    const markup = render('en', 'broken');
    expect(markup).toContain('The server failed.');
    expect(markup).toContain('Try again');
    expect(markup).not.toContain('Page not found');
  });
});
