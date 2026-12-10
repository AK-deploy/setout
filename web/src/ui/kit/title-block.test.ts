import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { TitleBlock } from './TitleBlock';

function render(node: ReactElement, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

const two = [h('button', { key: 'a', className: 'key' }, 'A'), h('button', { key: 'b', className: 'key key--ink' }, 'B')];

describe('title block', () => {
  it('names the sheet, its job and its mark', () => {
    const markup = render(h(TitleBlock, { back: '/', title: 'Virtual site', sub: 'Shanti Residency Block A', mark: 'P1' }));
    expect(markup).toContain('<footer class="tb"><div class="tb-info">');
    const link = markup.slice(markup.indexOf('<a '), markup.indexOf('</a>'));
    expect(link).toContain('class="tb-back"');
    expect(link).toContain('href="/"');
    expect(link).toContain('aria-label="Back"');
    expect(link).toContain('<svg class="pg pg-back"');
    expect(markup).toContain('<div class="tb-title"><p class="t1">Virtual site</p><p class="t2">Shanti Residency Block A</p></div>');
    expect(markup).toContain('<div class="tb-mark"><span class="m">P1</span></div>');
    expect(markup).not.toContain('tb-act');
  });

  it('the way back is named in Hindi', () => {
    expect(render(h(TitleBlock, { title: 'x' }), 'hi')).toContain('aria-label="पीछे"');
  });

  it('the start sheet has the mark and no way back', () => {
    const markup = render(h(TitleBlock, { back: null, title: 'Setout' }));
    expect(markup).toContain('<span class="tb-back" aria-hidden="true">');
    expect(markup).toContain('pg pg-mark');
    expect(markup).not.toContain('<a ');
  });

  it('a way back in code is a button', () => {
    const markup = render(h(TitleBlock, { back: () => undefined, title: 'x' }));
    expect(markup).toContain('<button type="button" class="tb-back" aria-label="Back">');
  });

  it('a lettered mark with a name is an image', () => {
    expect(render(h(TitleBlock, { mark: 'mm', markName: 'All sizes in millimetres' }))).toContain(
      '<span class="m" role="img" aria-label="All sizes in millimetres">mm</span>',
    );
    const plate = render(h(TitleBlock, { mark: h('span', { className: 'plate plate--nb' }, '19') }));
    expect(plate).toContain('<div class="tb-mark"><span class="plate plate--nb">19</span></div>');
    expect(plate).not.toContain('class="m"');
    expect(render(h(TitleBlock, { mark: 1 }))).toContain('<span class="m">1</span>');
    expect(render(h(TitleBlock, { mark: '1:50', scale: '1:50' }))).toContain('<span class="sc">1:50</span></div>');
    expect(render(h(TitleBlock, { title: 'x' }))).not.toContain('tb-mark');
  });

  it('the cells that act come last, the main one last of all', () => {
    const markup = render(h(TitleBlock, { title: 'x' }, ...two));
    expect(markup).toContain('<div class="tb-act">');
    expect(markup.endsWith('<button class="key">A</button><button class="key key--ink">B</button></div></footer>')).toBe(true);
    expect(markup.indexOf('key key--ink')).toBeGreaterThan(markup.indexOf('class="key"'));
    expect(render(h(TitleBlock, { title: 'x', lead: 'wide' }, ...two))).toContain('class="tb-act lead-wide"');
  });

  it('the action row alone', () => {
    const markup = render(h(TitleBlock, { info: false }, two[0]));
    expect(markup).not.toContain('tb-info');
    expect(markup.match(/tb-act/g)?.length).toBe(1);
  });

  it('no title lines without words', () => {
    expect(render(h(TitleBlock, {}))).toContain('<div class="tb-title"></div>');
  });
});
