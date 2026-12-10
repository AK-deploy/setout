import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { demoProject } from '../../../../shared/demo';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { CUE_INK_MS } from '../ModelView';
import { Viewer, pickedFromAddress } from '../Viewer';
import { partName } from './element';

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
    const names = imports.flatMap((line) => [...(line.match(/\{([^}]*)\}/)?.[1] ?? '').split(',')].map((n) => n.trim().replace(/^type /, '')).filter(Boolean));
    for (const old of ['PhonePage', 'WidePage', 'useFrame', 'Header', 'FootBand', 'Button', 'TextButton', 'Field', 'More', 'Said', 'FloorControl']) expect(names).not.toContain(old);
    expect(imports.filter((line) => line.includes('FloorControl') || line.includes('shell.css'))).toEqual([]);
    for (const banned of ['KIND_COLOUR', 'STATUS_SCENE', 'Layers']) expect(text).not.toContain(banned);
  });
});

const seen = { getItem: () => '1', setItem: () => undefined };
const unseen = { getItem: () => null, setItem: () => undefined };

describe('a part is picked from the start', () => {
  const parts = demoProject().elements;
  beforeEach(() => {
    vi.stubGlobal('sessionStorage', seen);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('is one sheet with its head, staff, rail, model, parts and the entry of the first ground-floor column', () => {
    const markup = render();
    expect(markup.startsWith('<div class="page s5">')).toBe(true);
    for (const gone of ['Tap an element', 'to see its', 'Drag to turn', 'scroll to zoom', 'class="sh-', 'class="phone"', 'class="hdr"']) expect(markup).not.toContain(gone);
    expect(markup).toContain('<span class="t-title">Shanti Residency Block A</span>');
    expect(markup).toContain('Baner, Pune');
    for (const name of ['Second floor, level +6.450', 'First floor, level +3.450', 'Ground floor, level +0.450', 'All floors']) expect(markup).toContain(`aria-label="${name}"`);
    for (const key of ['Turn left', 'Turn right', 'Zoom in', 'Zoom out']) expect(markup).toContain(`aria-label="${key}"`);
    expect(markup).toContain('role="application" aria-label="Design model. Arrow keys step through the parts."');
    const list = markup.slice(markup.indexOf('class="plist"'));
    const buttons = [...list.slice(0, list.indexOf('</div>')).matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map((m) => m[1]);
    expect(buttons).toHaveLength(parts.length);
    expect(buttons[0]).toBe(partName(parts[0]!, 'en'));
    expect(markup).toContain('<p class="t1">Column A1</p><p class="t2">ground floor</p>');
    for (const row of ['Main bars', 'Ties', 'Clear cover', 'M25', 'Fe 500D']) expect(markup).toContain(row);
  });

  it('says it in Hindi', () => {
    const markup = render('hi');
    for (const word of ['कॉलम A1', 'भूतल', 'मुख्य सरिया', 'सभी मंज़िलें', 'डिज़ाइन मॉडल। तीर के बटन से हिस्से बदलें।']) expect(markup).toContain(word);
  });

  it('has one h1, for a screen reader, that names the sheet', () => {
    const en = render();
    expect(en.match(/<h1/g)).toHaveLength(1);
    expect(en).toContain('<h1 class="sr">3D model, Shanti Residency Block A</h1>');
    expect(render('hi')).toContain('<h1 class="sr">3D मॉडल, शांति रेज़िडेंसी ब्लॉक A</h1>');
    expect(render('hi')).toContain('<span class="t-title">शांति रेज़िडेंसी ब्लॉक A</span><span class="t-min">बाणेर, पुणे</span>');
  });

  it('asks no question where no model is connected, and says nothing about the inside', () => {
    const markup = render();
    expect(markup).not.toContain('class="ask');
    expect(markup).not.toContain('<input');
    for (const gone of ['No AI model is connected', 'Used:', 'saw:']) expect(markup).not.toContain(gone);
    const seen = markup.replace(/<[^>]*class="sr"[^>]*>[^<]*<\/[^>]+>/g, '');
    expect(seen).not.toContain('Last check');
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

describe('the cue', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('is the page’s only instruction, and it is not a sentence', () => {
    const text = source('../Viewer.tsx');
    for (const part of ['cueSeen(', 'markCueSeen(', 'hasPressed(', 'prefers-reduced-motion', 'useLanguageSettled(', 'onCueStart', 'onCueEnd', 'rest={!pressed}'])
      expect(text).toContain(part);
    expect(text).not.toMatch(/tap an? |to see its|drag to|pinch|scroll to zoom/i);
  });

  it('follows the times of the model', () => {
    expect(CUE_INK_MS).toBe(1150);
    expect(source('../Viewer.tsx')).toContain('ENTRY_AFTER_INK_MS = 550');
  });

  it('is not played again in the same session: the picked state stands at once', () => {
    vi.stubGlobal('sessionStorage', seen);
    const markup = render();
    for (const gone of ['is-cue', 'cue-go', 'ent-ruling', 'tt-pre']) expect(markup).not.toContain(gone);
    expect(markup).toContain('<p class="t1">Column A1</p>');
  });

  it('starts with the ruling and both names in one cell when it has not been seen', () => {
    vi.stubGlobal('sessionStorage', unseen);
    const markup = render();
    expect(markup.startsWith('<div class="page s5 is-cue">')).toBe(true);
    expect(markup).toContain('<div class="rows ent-ruling" aria-hidden="true">' + '<div></div>'.repeat(9) + '</div>');
    expect(markup).toContain('<span class="tt tt-pre">3D model</span>');
    expect(markup).toContain('<span class="tt tt-pre">Shanti Residency Block A</span>');
    expect(markup).toContain('<span class="tt tt-el">');
    expect(markup).not.toContain('class="ent"');
  });
});

describe('the cue starts when the sheet moves', () => {
  it('reads `go` on the sheet that holds the model, which is where Sheet puts it, not on <html>', () => {
    const src = readFileSync(new URL('../ModelView.tsx', import.meta.url), 'utf8');
    expect(src).toContain("const sheet = el.closest('.page');");
    expect(src).toContain("sheet?.classList.contains('go')");
    expect(src).toContain('cueWatch.observe(sheet,');
    expect(src).not.toContain('cueWatch.observe(root');
  });
});
