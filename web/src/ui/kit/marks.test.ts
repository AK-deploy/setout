import { readFileSync } from 'node:fs';
import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { Bubble } from './Bubble';
import { Plate } from './Plate';
import { Tag } from './Tag';

function render(node: ReactElement, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

describe('a plate of the new language names its kind', () => {
  it('draws the three kinds, the size and the extra class', () => {
    expect(render(h(Plate, { n: 19, kind: 'nb' }))).toBe('<span class="plate plate--nb">19</span>');
    expect(render(h(Plate, { n: 19, kind: 'cj' }))).toContain('class="plate plate--cj"');
    expect(render(h(Plate, { n: 19, kind: 'ok' }))).toContain('class="plate plate--ok"');
    expect(render(h(Plate, { n: 19, kind: 'nb', size: 'l' }))).toContain('class="plate plate--nb plate--l"');
    expect(render(h(Plate, { n: 19, kind: 'nb', className: 'is-cur' }))).toContain('class="plate plate--nb is-cur"');
  });
});

describe('a plate that stands alone is a named image', () => {
  it('has role and label only when it has a name', () => {
    const named = render(h(Plate, { n: 19, kind: 'nb', name: '19, not built' }));
    expect(named).toContain('role="img"');
    expect(named).toContain('aria-label="19, not built"');
    const bare = render(h(Plate, { n: 19, kind: 'nb' }));
    expect(bare).not.toContain('role=');
    expect(bare).not.toContain('aria-label');
  });
});

describe('a plate always names its kind', () => {
  it('has no old flags and draws the kind', () => {
    const source = readFileSync(new URL('./Plate.tsx', import.meta.url), 'utf8');
    expect(source).not.toContain('cannot');
    expect(source).not.toContain('plain');
    expect(render(h(Plate, { n: 18, kind: 'ok' }))).toContain('class="plate plate--ok"');
  });
});

describe('a tag and a bubble', () => {
  it('letters a mark in a box and a grid bubble', () => {
    expect(render(h(Tag, { children: 'P-1' }))).toBe('<span class="tag">P-1</span>');
    const named = render(h(Tag, { name: 'Pad P-1', children: 'P-1' }));
    expect(named).toContain('role="img"');
    expect(named).toContain('aria-label="Pad P-1"');
    expect(render(h(Bubble, { children: 'B' }))).toBe('<span class="bub">B</span>');
  });
});
