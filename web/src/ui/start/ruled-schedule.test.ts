import { readFileSync } from 'node:fs';
import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LanguageProvider } from '../../lib/i18n';
import { GHOST_ROWS, RuledSchedule } from './RuledSchedule';

function render(node: ReactElement): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: 'en', children: node }));
}

const head = h('th', { scope: 'col' }, 'When');
const head2 = [h('th', { scope: 'col', key: 'a' }, 'When'), h('th', { scope: 'col', key: 'b' }, 'View')];
const row = h('tr', null, h('td', null, 'a'), h('td', null, 'b'));

describe('a paper table with one head row', () => {
  it('opens as the paper, the named table, its head and its real rows', () => {
    const markup = render(h(RuledSchedule, { className: 'rev', label: 'Checks', cols: 2, head: head2, children: row }));
    expect(
      markup.startsWith(
        '<div class="paper"><table class="rev" aria-label="Checks"><thead><tr><th scope="col">When</th><th scope="col">View</th></tr></thead><tbody><tr><td>a</td><td>b</td></tr>',
      ),
    ).toBe(true);
  });
});

describe('is ruled to the foot', () => {
  it('holds 14 empty hidden rows, each with `cols` empty cells', () => {
    expect(GHOST_ROWS).toBe(14);
    const markup = render(h(RuledSchedule, { className: 'rev', label: 'Checks', cols: 3, head, children: row }));
    const ghosts = markup.match(/<tr class="gz" aria-hidden="true">(<td><\/td>){3}<\/tr>/g) ?? [];
    expect(ghosts).toHaveLength(14);
    expect(markup.match(/<tr class="gz"/g)).toHaveLength(14);
  });

  it('with no children the body holds the empty rows only', () => {
    const markup = render(h(RuledSchedule, { className: 'rec', label: 'Records', cols: 2, head }));
    const body = markup.slice(markup.indexOf('<tbody>'), markup.indexOf('</tbody>'));
    expect(body.match(/<tr/g)).toHaveLength(14);
    expect(body.match(/<tr class="gz" aria-hidden="true">/g)).toHaveLength(14);
  });
});

describe('a column grid when asked', () => {
  it('puts the colgroup before the head', () => {
    const markup = render(h(RuledSchedule, { className: 'rec', label: 'Records', cols: 1, head, colgroup: h('col', { className: 'rec-c1' }) }));
    expect(markup).toContain('<colgroup><col class="rec-c1"/></colgroup>');
    expect(markup.indexOf('<colgroup>')).toBeLessThan(markup.indexOf('<thead>'));
  });

  it('has none without it', () => {
    const markup = render(h(RuledSchedule, { className: 'rec', label: 'Records', cols: 1, head }));
    expect(markup).not.toContain('<colgroup');
  });
});

describe('its sheet rules between rows only', () => {
  const css = readFileSync(new URL('./schedule.css', import.meta.url), 'utf8');
  it('rules the bottom of every cell and draws no vertical rule', () => {
    const rule = css.split('\n').find((line) => line.startsWith('.mx th, .mx td')) ?? '';
    expect(rule).toContain('border-bottom: var(--w1) solid var(--ink)');
    expect(css).not.toContain('border-left');
    expect(css).not.toContain('border-right');
  });
});
