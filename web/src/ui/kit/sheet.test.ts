import { readFileSync } from 'node:fs';
import { createElement as h, type ReactElement, useContext } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { HATCH } from './HatchDefs';
import { PhonePage } from './Page';
import { mayGo, MotionHold, Sheet, WIDE_QUERY } from './Sheet';


function render(node: ReactElement, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

const p = (text: string): ReactElement => h('p', null, text);

describe('sheet', () => {
  it('holds head, field, panel and foot in keyboard order', () => {
    const markup = render(h(Sheet, { className: 's9', head: p('H'), field: p('F'), panel: p('P'), foot: h('footer', { className: 'tb' }, 'T') }));
    expect(markup.startsWith('<div class="page s9"><div class="frame sheet">')).toBe(true);
    const at = ['<header class="head">', '<main class="field" id="main" tabindex="-1">', '<section class="panel">', '<footer class="tb">'].map((s) => markup.indexOf(s));
    for (const i of at) expect(i).toBeGreaterThan(-1);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it('draws the laptop frame once', () => {
    const markup = render(h(Sheet, { field: p('F') }));
    const x = '<div class="zones zx" aria-hidden="true">' + [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `<span>${n}</span>`).join('') + '</div>';
    const y = '<div class="zones zy" aria-hidden="true">' + ['A', 'B', 'C', 'D', 'E', 'F'].map((n) => `<span>${n}</span>`).join('') + '</div>';
    expect(markup).toContain(x);
    expect(markup).toContain(y);
    expect(markup.split('class="zones zx"').length).toBe(2);
    for (const m of ['cm cm-t', 'cm cm-b', 'cm cm-l', 'cm cm-r']) expect(markup).toContain(`<i class="${m}" aria-hidden="true">`);
  });

  it('a hidden h1 only when asked, and never two', () => {
    const withH1 = render(h(Sheet, { h1: 'Checks', field: p('F') }));
    expect(withH1).toContain('<h1 class="sr">Checks</h1>');
    expect(withH1.split('<h1').length).toBe(2);
    expect(withH1.indexOf('<h1')).toBeLessThan(withH1.indexOf('<main'));
    const plain = render(h(Sheet, { field: p('F') }));
    expect(plain).not.toContain('<h1');
    expect(plain).not.toContain('<header');
    expect(plain).not.toContain('<section class="panel">');
    expect(plain).not.toContain('<footer');
  });

  it('does not start motion in the first paint', () => {
    const markup = render(h(Sheet, { className: 's9', field: p('F') }));
    expect(markup.startsWith('<div class="page s9">')).toBe(true);
    expect(/^<div class="[^"]*\bgo\b/.test(markup)).toBe(false);
  });

  it('motion waits for the first picture and for the language block', () => {
    expect(mayGo(true, false)).toBe(true);
    expect(mayGo(false, false)).toBe(false);
    expect(mayGo(true, true)).toBe(false);
    expect(mayGo(false, true)).toBe(false);
    const Probe = () => h('span', null, String(useContext(MotionHold)));
    expect(renderToStaticMarkup(h(Probe))).toContain('false');
    expect(renderToStaticMarkup(h(MotionHold.Provider, { value: true }, h(Probe)))).toContain('true');
    const source = readFileSync(new URL('./Sheet.tsx', import.meta.url), 'utf8');
    expect(source).toContain('useContext(MotionHold)');
    expect(source).toContain('[ready, held]');
  });

  it("draws the five hatches with the kit's colours", () => {
    const markup = render(h(Sheet, { field: p('F') }));
    for (const id of ['h-brick', 'h-conc', 'h-earth', 'h-pen', 'h-set']) expect(markup.split(`id="${id}"`).length).toBe(2);
    const pen = markup.slice(markup.indexOf('id="h-pen"'), markup.indexOf('</pattern>', markup.indexOf('id="h-pen"')));
    expect(pen).toContain('stroke="#a50e1a"');
    expect(HATCH.concrete).toBe('url(#h-conc)');
    expect(HATCH.setAside).toBe('url(#h-set)');
    const source = readFileSync(new URL('./HatchDefs.tsx', import.meta.url), 'utf8');
    expect(/#[0-9a-fA-F]{6}/.test(source)).toBe(false);
  });

  it("the wide query is the design's", () => {
    expect(WIDE_QUERY).toBe('(min-width: 960px), (orientation: landscape) and (max-height: 540px)');
    const css = readFileSync(new URL('../../styles/system.css', import.meta.url), 'utf8');
    if (css.includes('.frame.sheet')) expect(css).toContain('@media (min-width: 960px), (orientation: landscape) and (max-height: 540px)');
  });

  it('the old pages are untouched', () => {
    const markup = render(h(PhonePage, { header: h('header', null, 'x'), children: p('b') }));
    expect(markup).toContain('<div class="phone">');
  });
});
