import { createElement as h, type CSSProperties, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { Cells } from './Cells';
import { ListRow } from './List';
import { Pictogram } from './Pictogram';
import { FoldRow, Row, Rows } from './Rows';

function render(node: ReactElement, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

describe('a list of ruled rows', () => {
  it('is a ul with a name, one li per row', () => {
    const markup = render(h(Rows, { label: 'QR sheets', children: h(Row, { label: 'Ties', value: '8 mm @ 150 c/c' }) }));
    expect(markup).toContain('<ul class="rows" aria-label="QR sheets">');
    expect(markup).toContain('<li><span class="lab">Ties</span><span class="val">8 mm @ 150 c/c</span></li>');
    expect(markup).toContain('</ul>');
  });
});

describe('a schedule', () => {
  it('is a definition list, labelled by a pictogram with its word for a screen reader', () => {
    const markup = render(
      h(Rows, {
        as: 'dl',
        className: 'u-rows',
        label: 'Unit',
        children: h(Row, {
          label: h(Pictogram, { name: 'unit' }),
          labelName: 'Unit',
          value: h('span', { className: 'tag' }, 'CH-01'),
          end: h(Pictogram, { name: 'tick', label: 'matches' }),
        }),
      }),
    );
    expect(markup).toContain('<dl class="rows u-rows"><div><dt class="lab">');
    expect(markup).toContain('pg pg-unit');
    expect(markup).toContain('<span class="sr">Unit</span></dt><dd class="val"><span class="tag">CH-01</span><span class="end">');
    const tick = markup.slice(markup.indexOf('pg pg-tick') - 20);
    expect(tick).toContain('role="img"');
    expect(tick).toContain('aria-label="matches"');
    const dl = markup.slice(0, markup.indexOf('>') + 1);
    expect(dl).not.toContain('aria-label');
  });

  it('lets a row carry its motion', () => {
    const markup = render(
      h(Rows, {
        as: 'dl',
        children: h(Row, { className: 'a-wipe-r', style: { '--d': '150ms' } as CSSProperties, label: 'x', value: 'y' }),
      }),
    );
    expect(markup).toContain('<div class="a-wipe-r" style="--d:150ms">');
  });

  it('holds the children of a row with neither label nor value', () => {
    const markup = render(h(Rows, { children: h(Row, { children: h('a', { href: '/x' }, 'Details') }) }));
    expect(markup).toContain('<li><a href="/x">Details</a></li>');
  });
});

describe('a fold', () => {
  it('is closed, a button, and says so', () => {
    const markup = render(h(Rows, { children: h(FoldRow, { summary: '67 seen built', children: h('p', null, 'Inside the fold') }) }));
    expect(markup).toContain('<li class="fold"><button type="button" class="fold-head" aria-expanded="false">67 seen built');
    expect(markup).toContain('pg pg-plus end');
    expect(markup).not.toContain('Inside the fold');
    expect(markup).not.toContain('fold-body');
    expect(markup).not.toContain('<details');
    expect(markup).not.toContain('<summary');
  });

  it('shows its body with a minus when open', () => {
    const markup = render(h(Rows, { children: h(FoldRow, { summary: '67 seen built', open: true, children: h('p', null, 'Inside the fold') }) }));
    expect(markup).toContain('aria-expanded="true"');
    expect(markup).toContain('pg pg-minus end');
    expect(markup).toContain('<div class="fold-body"><p>Inside the fold</p></div>');
    expect(markup).not.toContain('<details');
    expect(markup).not.toContain('<summary');
  });
});

describe('cells', () => {
  it('are one ruled strip', () => {
    const links = [h('a', { key: 1, href: '/a' }, 'A'), h('a', { key: 2, href: '/b' }, 'B'), h('a', { key: 3, href: '/c' }, 'C')];
    const nav = render(h(Cells, { as: 'nav', label: 'Places', children: links }));
    expect(nav).toContain('<nav class="cells" aria-label="Places">');
    expect(nav).toContain('<a href="/a">A</a><a href="/b">B</a><a href="/c">C</a></nav>');
    const div = render(h(Cells, { label: 'Places', children: links }));
    expect(div).toContain('<div class="cells">');
    expect(div).not.toContain('aria-label');
  });
});

describe('the old list', () => {
  it('is untouched', () => {
    const markup = render(h(ListRow, { onClick: () => undefined, plate: 'CH-01', what: 'Column', outcome: 'ok' }));
    expect(markup).toContain('class="row"');
  });
});
