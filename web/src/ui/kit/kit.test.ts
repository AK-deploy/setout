import { readFileSync } from 'node:fs';
import { createElement as h, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BRAND } from '../../../../shared/brand';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { Button, FootBand, Header, INK, INK2, LangSwitch, MAGENTA, PAPER, PEN, PhonePage, WidePage, cx } from './index';

function render(node: ReactElement, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

/** The opening tag that carries `needle` (a class, an id or an attribute), whole. */
function tagWith(markup: string, needle: string): string {
  const at = markup.indexOf(needle);
  if (at < 0) return '';
  const start = markup.lastIndexOf('<', at);
  return markup.slice(start, markup.indexOf('>', at) + 1);
}

const body = (text: ReactNode): ReactNode => h('p', null, text);

describe('cx', () => {
  it('joins the truthy parts with a space', () => {
    expect(cx('a', false, null, undefined, '', 'b')).toBe('a b');
  });
});

describe('phone page', () => {
  it('holds header, main and foot in order', () => {
    const markup = render(h(PhonePage, { header: h(Header, {}), foot: h(FootBand, { main: 'Go' }), children: body('Body') }));
    expect(markup.startsWith('<div class="phone"><header class="hdr">')).toBe(true);
    const header = markup.indexOf('<header class="hdr">');
    const main = markup.indexOf('<main id="main" tabindex="-1">');
    const foot = markup.indexOf('<footer class="foot">');
    expect(header).toBeGreaterThan(-1);
    expect(main).toBeGreaterThan(header);
    expect(foot).toBeGreaterThan(main);
    expect(markup.endsWith('</footer></div>')).toBe(true);
  });
});

describe('wide page', () => {
  it('has the picture, the side main and the act last in the side', () => {
    const markup = render(h(WidePage, { pic: 'Picture', act: h('span', null, 'Act'), children: body('List') }));
    expect(markup.startsWith('<div class="wide"><div class="wide-pic">Picture</div><main id="main" tabindex="-1" class="wide-side">')).toBe(true);
    expect(markup.endsWith('<div class="wide-act"><span>Act</span></div></main></div>')).toBe(true);
    expect(markup.indexOf('List')).toBeLessThan(markup.indexOf('wide-act'));
  });

  it('has no act block without act', () => {
    expect(render(h(WidePage, { pic: 'P', children: body('L') }))).not.toContain('wide-act');
  });

  it('puts the main landmark in the left pane with mainIn pic', () => {
    const markup = render(h(WidePage, { pic: 'Table', mainIn: 'pic', children: 'Side' }));
    expect(markup).toBe('<div class="wide"><div class="wide-pic"><main id="main" tabindex="-1">Table</main></div><div class="wide-side">Side</div></div>');
  });
});

describe('header', () => {
  it('shows the project without a middle dot, linked to the start, and the place', () => {
    const markup = render(h(Header, { project: 'Shanti Residency · Block A', place: 'P1 front, left corner' }));
    expect(markup).toContain('<p class="hdr-proj"><a href="/">Shanti Residency Block A</a></p>');
    expect(markup).toContain('<p class="hdr-place">P1 front, left corner</p>');
    expect(markup).not.toContain('·');
  });

  it('with neither, the name stands first and the place line is empty', () => {
    const markup = render(h(Header, {}));
    expect(markup).toContain(`<p class="hdr-proj"><a href="/">${BRAND.name}</a></p>`);
    expect(markup).toContain('<p class="hdr-place"></p>');
  });
});

describe('language switch', () => {
  it('marks the current language in English', () => {
    const markup = render(h(LangSwitch, {}));
    expect(tagWith(markup, 'lang="en"')).toContain('aria-current="true"');
    expect(tagWith(markup, 'lang="hi"')).not.toContain('aria-current');
    expect(markup).toContain('>English</a>');
    expect(markup).toContain('>हिन्दी</a>');
    expect(markup).toContain('aria-label="Language"');
  });

  it('marks the current language in Hindi', () => {
    const markup = render(h(LangSwitch, {}), 'hi');
    expect(tagWith(markup, 'lang="hi"')).toContain('aria-current="true"');
    expect(tagWith(markup, 'lang="en"')).not.toContain('aria-current');
    expect(markup).toContain('>English</a>');
    expect(markup).toContain('>हिन्दी</a>');
    expect(markup).toContain('aria-label="भाषा"');
  });

  it('links plainly to ?lang=en and ?lang=hi', () => {
    const markup = render(h(LangSwitch, {}));
    expect(markup).toContain('href="?lang=en"');
    expect(markup).toContain('href="?lang=hi"');
  });
});

describe('foot band order', () => {
  it('puts the other button before the main one in the side layout', () => {
    const markup = render(h(FootBand, { ask: 'Sure?', main: h('b', null, 'Confirm'), other: h('i', null, 'False alarm'), after: 'Later' }));
    expect(markup).toContain('<div class="foot-two"><i>False alarm</i><b>Confirm</b></div>');
    expect(markup.indexOf('foot-ask')).toBeLessThan(markup.indexOf('foot-two'));
    expect(markup.indexOf('Later')).toBeGreaterThan(markup.indexOf('Confirm'));
    expect(markup).toContain('<p class="foot-after">Later</p>');
  });

  it('puts the main button first in the stack layout', () => {
    const markup = render(h(FootBand, { layout: 'stack', main: h('b', null, 'Main'), other: h('i', null, 'Other') }));
    expect(markup).toContain('<div class="foot-stack"><b>Main</b><i>Other</i></div>');
  });

  it('has no wrapper with one button, and the screen lines come before the buttons', () => {
    const markup = render(h(FootBand, { main: h('b', null, 'Only'), children: h('p', null, 'Line') }));
    expect(markup).not.toContain('foot-two');
    expect(markup).not.toContain('foot-stack');
    expect(markup.indexOf('Line')).toBeLessThan(markup.indexOf('Only'));
  });
});

describe('buttons', () => {
  it('maps the kind to a class', () => {
    expect(render(h(Button, { children: 'x' }))).toContain('class="btn"');
    expect(render(h(Button, { kind: 'alt', children: 'x' }))).toContain('class="btn btn--alt"');
    expect(render(h(Button, { kind: 'paper', children: 'x' }))).toContain('class="btn2"');
  });

  it('renders sub as small, a link for `to`, and a blocked button without href', () => {
    expect(render(h(Button, { sub: 'off the day report', children: 'x' }))).toContain('<small>off the day report</small>');
    const link = render(h(Button, { to: '/checks', children: 'x' }));
    expect(link).toContain('<a ');
    expect(link).toContain('href="/checks"');
    const blocked = render(h(Button, { to: '/checks', blocked: true, sub: 'Lock first', children: 'x' }));
    expect(blocked).toContain('aria-disabled="true"');
    expect(blocked).not.toContain('href');
    expect(blocked).toContain('<button');
    expect(blocked).not.toContain(' disabled');
    expect(blocked).toContain('<small>Lock first</small>');
  });

  it('an external link keeps its onClick and gets rel with a new tab', () => {
    const f = () => undefined;
    const markup = render(h(Button, { href: 'https://wa.me/?text=x', target: '_blank', onClick: f, children: 'x' }));
    expect(markup).toContain('<a ');
    expect(markup).toContain('href="https://wa.me/?text=x"');
    expect(markup).toContain('rel="noopener"');
  });
});

describe('kit colours are the five', () => {
  it('equal the hex values of tokens.css', () => {
    const css = readFileSync(new URL('../../styles/tokens.css', import.meta.url), 'utf8');
    const value = (name: string) => new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(css)?.[1];
    expect(value('paper')).toBe(PAPER);
    expect(value('ink')).toBe(INK);
    expect(value('ink2')).toBe(INK2);
    expect(value('pen')).toBe(PEN);
    expect(value('magenta')).toBe(MAGENTA);
  });
});
