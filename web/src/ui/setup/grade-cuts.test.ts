import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { GradeCuts, type GradeCutsProps } from './GradeCuts';

const render = (over: Partial<GradeCutsProps>, lang: UiLanguage = 'en') => {
  const props: GradeCutsProps = { concrete: '', steel: '', boxed: new Set(), onChange: () => {}, onTouch: () => {}, ...over };
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: h(GradeCuts, props) }));
};

const count = (html: string, needle: RegExp) => (html.match(needle) ?? []).length;

describe('two radio groups of lettered cells', () => {
  const html = render({ concrete: 'M25', steel: 'Fe 500D' });
  it('has the grades block and two lettered groups', () => {
    expect(html).toContain('<div class="grades">');
    expect(count(html, /class="cut cut--fig"/g)).toBe(2);
    expect(count(html, /role="radiogroup"/g)).toBe(2);
    expect(html).toContain('aria-label="Concrete grade"');
    expect(html).toContain('aria-label="Steel grade"');
  });
  it('has seven cells, two of them chosen', () => {
    expect(count(html, /role="radio"/g)).toBe(7);
    for (const g of ['M20', 'M25', 'M30', 'M35', 'Fe 415', 'Fe 500', 'Fe 500D']) expect(html).toContain(`data-v="${g}"`);
    expect(count(html, /aria-checked="true"/g)).toBe(2);
    expect(html).toMatch(/aria-checked="true"[^>]*data-v="M25"|data-v="M25"[^>]*aria-checked="true"/);
    expect(html).toMatch(/aria-checked="true"[^>]*data-v="Fe 500D"|data-v="Fe 500D"[^>]*aria-checked="true"/);
  });
});

describe('a blank form has no cell chosen', () => {
  it('checks nothing', () => {
    expect(render({})).not.toContain('aria-checked="true"');
  });
});

describe('a grade the list does not have is one more cell, chosen', () => {
  it('keeps M40 as a fifth cell', () => {
    const html = render({ concrete: 'M40' });
    const concrete = html.slice(0, html.indexOf('id="f-steelGrade"'));
    expect(count(concrete, /role="radio"(?!group)/g)).toBe(5);
    expect(concrete).toMatch(/aria-checked="true"[^>]*data-v="M40"|data-v="M40"[^>]*aria-checked="true"/);
    expect(concrete.lastIndexOf('data-v="M40"')).toBeGreaterThan(concrete.lastIndexOf('data-v="M35"'));
  });
  it('reads m 25 as M25 and adds no cell', () => {
    const html = render({ concrete: 'm 25' });
    const concrete = html.slice(0, html.indexOf('id="f-steelGrade"'));
    expect(count(concrete, /role="radio"(?!group)/g)).toBe(4);
    expect(concrete).toMatch(/aria-checked="true"[^>]*data-v="M25"|data-v="M25"[^>]*aria-checked="true"/);
  });
});

describe('each group stands beside its hatch and has an id to be found by', () => {
  const html = render({ concrete: 'M25', steel: 'Fe 500' });
  it('has the ids, the swatches and no colour', () => {
    expect(count(html, /class="gr"/g)).toBe(2);
    expect(html).toMatch(/class="gr"[^>]*id="f-concreteGrade"|id="f-concreteGrade"[^>]*class="gr"/);
    expect(html).toMatch(/class="gr"[^>]*id="f-steelGrade"|id="f-steelGrade"[^>]*class="gr"/);
    expect(count(html, /<svg class="sw"/g)).toBe(2);
    expect(count(html, /<svg class="sw"[^>]*aria-hidden="true"/g)).toBe(2);
    expect(html).toContain('url(#h-conc)');
    expect(html).not.toMatch(/#[0-9a-fA-F]{6}/);
  });
});

describe('an unsure grade carries the query mark and says so to a screen reader', () => {
  it('puts both inside the second group', () => {
    const html = render({ concrete: 'M25', steel: 'Fe 500', boxed: new Set(['f-steelGrade']) });
    expect(count(html, /class="uq"/g)).toBe(1);
    expect(count(html, /<span class="sr">Check this figure<\/span>/g)).toBe(1);
    const second = html.slice(html.indexOf('id="f-steelGrade"'));
    expect(second).toContain('class="uq"');
    expect(second).toContain('<span class="sr">Check this figure</span>');
    const first = html.slice(0, html.indexOf('id="f-steelGrade"'));
    expect(first).not.toContain('class="uq"');
  });
});

describe('in Hindi', () => {
  it('names the groups in Hindi and keeps the cells Latin', () => {
    const html = render({ concrete: 'M25', steel: 'Fe 500D' }, 'hi');
    expect(html).toContain('aria-label="कंक्रीट ग्रेड"');
    expect(html).toContain('aria-label="स्टील ग्रेड"');
    expect(html).toContain('data-v="M25"');
    expect(html).toContain('data-v="Fe 500D"');
  });
});
