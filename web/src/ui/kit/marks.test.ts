import { existsSync, readFileSync } from 'node:fs';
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

const styles = (name: string): string => new URL(`../../styles/${name}`, import.meta.url).pathname;
const legacyExists = existsSync(styles('legacy.css'));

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

describe('a plate written the old way is unchanged', () => {
  it('keeps its old markup and never carries a new kind', () => {
    const plain = render(h(Plate, { n: 51 }));
    const cannot = render(h(Plate, { n: 51, cannot: true }));
    const flat = render(h(Plate, { n: 51, plain: true }));
    expect(plain).toBe('<span class="plate">51</span>');
    expect(cannot).toContain('class="plate plate--cannot"');
    expect(flat).toContain('class="plate plate--plain"');
    for (const markup of [plain, cannot, flat]) {
      expect(markup).not.toContain('plate--nb');
      expect(markup).not.toContain('plate--cj');
      expect(markup).not.toContain('plate--ok');
    }
  });
});

describe('the two languages do not meet in the sheets', () => {
  it.skipIf(!legacyExists)('narrows the old plate rule and draws the kinds in system.css', () => {
    const legacy = readFileSync(styles('legacy.css'), 'utf8');
    const system = readFileSync(styles('system.css'), 'utf8');
    expect(legacy).toContain('.plate:not(.plate--nb, .plate--cj, .plate--ok)');
    expect(system).toContain('.plate--nb { background: var(--pen)');
    expect(system).toContain('.plate--cj { color: var(--pen); border: var(--w2) dashed var(--pen); }');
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
