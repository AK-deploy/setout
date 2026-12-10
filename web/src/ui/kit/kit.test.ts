import { readFileSync } from 'node:fs';
import { createElement as h, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BRAND } from '../../../../shared/brand';
import { WORDS } from '../../../../shared/words';
import { ApiFailure } from '../../lib/api';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import {
  Answer, BOARD, Button, CaptionBand, ErrorBoundary, FailureState, Field, FootBand, Header, HeaderRow, INK, LangSwitch, ListHead, ListRow, LoadingState, MAGENTA, Message, More, NotFoundState, Notice, OfflineState, PAPER, PEN, PhonePage, Plate, QuietLine, QuietRow, Said, SaidByModel, SaidByTable, ServerState, StatePage, Strip, Switch, TextControl, WidePage, cx, pageTitle, rupees, seconds, whatsappLink,
} from './index';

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
    expect(value('board')).toBe(BOARD);
    expect(value('pen')).toBe(PEN);
    expect(value('magenta')).toBe(MAGENTA);
  });
});

describe('language switch keeps the address', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('keeps every other query parameter and changes only lang', () => {
    vi.stubGlobal('location', { pathname: '/a/shanti-a/P1', search: '?photo=1', hash: '' });
    const hi = render(h(LangSwitch, {}));
    const hindi = tagWith(hi, 'lang="hi"');
    const english = tagWith(hi, 'lang="en"');
    expect(hindi).toContain('photo=1');
    expect(hindi).toContain('lang=hi');
    expect(english).toContain('photo=1');
    expect(english).toContain('lang=en');
  });

  it('replaces a lang already in the address instead of adding a second', () => {
    vi.stubGlobal('location', { pathname: '/', search: '?lang=hi&n=19', hash: '' });
    const markup = render(h(LangSwitch, {}));
    expect(markup).toContain('href="?lang=en&amp;n=19"');
    expect(markup).toContain('href="?lang=hi&amp;n=19"');
  });
});

describe('states', () => {
  const retry = () => undefined;

  it('not found: what, what to do, one way back', () => {
    const en = render(h(NotFoundState, {}));
    expect(en).toContain('<section class="state" role="status">');
    expect(en).toContain('<h2 class="state-what">Page not found</h2>');
    expect(en).toContain('<p>The link may be old.</p>');
    expect(en).toMatch(/<a [^>]*class="key"[^>]*><span>Go to the start<\/span><\/a>/);
    expect(tagWith(en, 'class="key"')).toContain('href="/"');
    const hi = render(h(NotFoundState, {}), 'hi');
    expect(hi).toContain('पेज नहीं मिला');
    expect(hi).toContain('लिंक पुराना हो सकता है।');
    expect(hi).toContain('शुरुआत पर जाएँ');
  });

  it('loading: busy, the one word, no button', () => {
    const en = render(h(LoadingState, {}));
    expect(en).toContain('aria-busy="true"');
    expect(en).toContain('>Loading</h2>');
    expect(en).not.toContain('<button');
    expect(en).not.toContain('<a ');
    expect(render(h(LoadingState, {}), 'hi')).toContain('लोड हो रहा है');
  });

  it('offline and server: the two sentences of each, a Try again button, role alert', () => {
    const offline = render(h(OfflineState, { onRetry: retry }));
    expect(offline).toContain('role="alert"');
    expect(offline).toContain('No connection. Nothing was sent.');
    expect(offline).toContain('Move to where there is signal.');
    expect(offline).toContain('<button type="button" class="key"><span>Try again</span></button>');
    const server = render(h(ServerState, { onRetry: retry }), 'hi');
    expect(server).toContain('role="alert"');
    expect(server).toContain('सर्वर तक पहुँच नहीं हो रही');
    expect(server).toContain('एक मिनट रुकें। कुछ नहीं भेजा गया।');
    expect(server).toContain('<button type="button" class="key"><span>फिर कोशिश करें</span></button>');
  });

  it('a failure is shown as what it is', () => {
    const offline = render(h(FailureState, { failure: new ApiFailure('x', 0, 'offline'), onRetry: retry }));
    expect(offline).toContain(WORDS.offlineWhat.en);
    const server = render(h(FailureState, { failure: new ApiFailure('The server answered 503.', 503, 'error'), onRetry: retry }));
    expect(server).toContain(WORDS.serverWhat.en);
    expect(server).not.toContain('The server answered 503.');
    const own = render(h(FailureState, { failure: new ApiFailure('No such check.', 404, 'not_found'), todo: 'Open the list of checks.' }));
    expect(own).toContain('<h2 class="state-what" lang="en">No such check.</h2>');
    expect(own).toContain('<p>Open the list of checks.</p>');
    expect(own).toContain('role="alert"');
    expect(() => render(h(FailureState, { failure: new Error('boom') }))).toThrow('boom');
  });

  it('the server\'s own sentence is shown whatever its status, and not the no-server words', () => {
    const sentence = 'The spending limit for the AI model is reached.';
    const markup = render(h(FailureState, { failure: new ApiFailure(sentence, 503, 'budget_reached'), onRetry: retry }));
    expect(markup).toContain(`<h2 class="state-what" lang="en">${sentence}</h2>`);
    expect(markup).not.toContain(WORDS.serverWhat.en);
    expect(markup).toContain('<span>Try again</span></button>');
  });

  it('a 404 never offers Try again, and a given action still shows', () => {
    const missing = new ApiFailure('No such check.', 404, 'not_found');
    expect(render(h(FailureState, { failure: missing, onRetry: retry }))).not.toContain('Try again');
    expect(render(h(FailureState, { failure: missing, onRetry: retry, action: h('a', { href: '/checks' }, 'All checks') }))).toContain('>All checks</a>');
  });

  it('keeps a caller\'s own action in place of Try again', () => {
    const markup = render(h(FailureState, { failure: new ApiFailure('No such check.', 404, 'not_found'), onRetry: retry, action: h('a', { href: '/checks' }, 'All checks') }));
    expect(markup).toContain('>All checks</a>');
    expect(markup).not.toContain('Try again');
  });

  it('state page: a sheet with the message in its field and a title block', () => {
    const markup = render(h(StatePage, { children: h(NotFoundState, {}) }));
    expect(markup.startsWith('<div class="page state-sheet"><div class="frame sheet">')).toBe(true);
    expect(markup).toContain('<main class="field" id="main" tabindex="-1"><div class="state-page"><section class="state"');
    expect(markup).toContain('<footer class="tb">');
    expect(tagWith(markup, 'class="tb-back"')).toContain('href="/"');
    expect(markup).toContain('<p class="t1">Setout</p>');
    expect(markup).not.toContain('class="phone"');
    expect(markup).not.toContain('class="hdr"');
    expect(markup).not.toContain('class="lang');
    expect(markup).not.toContain('class="btn2"');
    const named = render(h(StatePage, { project: 'Shanti Residency \u00b7 Block A', place: 'View P1', children: h(NotFoundState, {}) }));
    expect(named).toContain('<p class="t1">Shanti Residency Block A</p><p class="t2">View P1</p>');
  });

  it('a state that is the whole page is its one h1; a state inside a page stays an h2', () => {
    const page = render(h(StatePage, { children: h(NotFoundState, {}) }));
    expect(page).toContain('<h1 class="state-what">Page not found</h1>');
    expect(page.match(/<h1/g)).toHaveLength(1);
    expect(page).not.toContain('<h2');
    const own = render(h(StatePage, { children: h(FailureState, { failure: new ApiFailure('No such check.', 404, 'not_found') }) }));
    expect(own).toContain('<h1 class="state-what" lang="en">No such check.</h1>');
    const loading = render(h(StatePage, { children: h(LoadingState, {}) }));
    expect(loading).toContain('>Loading</h1>');
    const inside = render(h(NotFoundState, {}));
    expect(inside).toContain('<h2 class="state-what">Page not found</h2>');
    expect(inside).not.toContain('<h1');
  });
});

describe('error boundary', () => {
  it('shows the page when nothing failed', () => {
    expect(render(h(ErrorBoundary, { children: h('p', null, 'Page') }))).toBe('<p>Page</p>');
  });

  it('turns only a page-code fetch failure into a state', () => {
    const fetchFailed = ErrorBoundary.getDerivedStateFromError(new TypeError('Failed to fetch dynamically imported module: /assets/Checks.js'));
    expect(fetchFailed.fault).toBe('server');
    vi.stubGlobal('navigator', { onLine: false });
    expect(ErrorBoundary.getDerivedStateFromError(new TypeError('Importing a module script failed.')).fault).toBe('offline');
    vi.unstubAllGlobals();
    const own = ErrorBoundary.getDerivedStateFromError(new Error('boom'));
    expect(own.fault).toBeUndefined();
    expect(own.error).toBeInstanceOf(Error);
  });
});

describe('answer', () => {
  it('has the h1 and the rest in one span per sentence', () => {
    const markup = render(h(Answer, { rest: '70 show no difference. That is not a sign\u2011off.', children: '5 of 75 need a person' }));
    expect(markup).toContain('<h1 class="answer">5 of 75 need a person</h1>');
    expect(markup).toContain('<p class="rest"><span>70 show no difference.</span> <span>That is not a sign\u2011off.</span></p>');
    expect(markup.match(/<span>/g)).toHaveLength(2);
  });

  it('has no rest line without rest', () => {
    expect(render(h(Answer, { children: 'x' }))).not.toContain('class="rest"');
  });
});

describe('plate', () => {
  it('is the red plate, with cannot and plain as classes', () => {
    expect(render(h(Plate, { n: 51 }))).toBe('<span class="plate">51</span>');
    expect(render(h(Plate, { n: 51, cannot: true }))).toBe('<span class="plate plate--cannot">51</span>');
    expect(render(h(Plate, { n: 7, plain: true }))).toBe('<span class="plate plate--plain">7</span>');
  });
});

describe('caption band', () => {
  it('leaves out an empty line, and draws no band when none is left', () => {
    const markup = render(h(CaptionBand, { lines: ['Outline of the drawing.', '', 'Not to scale.'] }));
    expect(markup).toBe('<ul class="capband"><li>Outline of the drawing.</li><li>Not to scale.</li></ul>');
    expect(render(h(CaptionBand, { lines: [null, '', false] }))).toBe('');
    expect(render(h(CaptionBand, { lines: [] }))).toBe('');
  });
});

describe('quiet line', () => {
  it('has one span per item and no middle dot', () => {
    const markup = render(h(QuietLine, { items: ['gemini-3.5-flash', '96 s', '\u20b93.97'] }));
    expect(markup).toBe('<p class="quiet"><span>gemini-3.5-flash</span><span>96 s</span><span>\u20b93.97</span></p>');
    expect(markup).not.toContain('\u00b7');
  });
});

describe('quiet row, text control, header row', () => {
  it('QuietRow is div.quiet-line with p.quiet, one span per item, then the control', () => {
    const control = h(TextControl, { pressed: false, children: 'Show the drawing' });
    const markup = render(h(QuietRow, { items: ['gemini-3.5-flash', '96 s'], control }));
    expect(markup).toBe('<div class="quiet-line"><p class="quiet"><span>gemini-3.5-flash</span><span>96 s</span></p><button type="button" class="ctl" aria-pressed="false">Show the drawing</button></div>');
    expect(render(h(QuietRow, { items: ['a'], className: 'x' }))).toBe('<div class="quiet-line x"><p class="quiet"><span>a</span></p></div>');
  });

  it('TextControl is a button, or a link with `to`; aria-pressed only when given', () => {
    expect(render(h(TextControl, { pressed: true, children: 'x' }))).toBe('<button type="button" class="ctl" aria-pressed="true">x</button>');
    expect(render(h(TextControl, { children: 'x' }))).toBe('<button type="button" class="ctl">x</button>');
    expect(render(h(TextControl, { to: '/new', children: 'Check again' }))).toBe('<a href="/new" class="ctl">Check again</a>');
  });

  it('HeaderRow is the sheet and the language, no project', () => {
    const markup = render(h(HeaderRow, { place: 'P1 front' }));
    expect(markup.startsWith('<header class="hdr-row"><p class="hdr-place">P1 front</p>')).toBe(true);
    expect(markup).toContain('class="lang');
    expect(markup).not.toContain('hdr-proj');
    expect(render(h(HeaderRow, {}))).toContain('<p class="hdr-place"></p>');
  });
});

describe('page title', () => {
  it('drops one closing full stop before the name', () => {
    expect(pageTitle('Same sealed cases, three builds.', 'Setout: x')).toBe('Same sealed cases, three builds, Setout: x');
    expect(pageTitle('\u0924\u0940\u0928 \u092c\u093f\u0932\u094d\u0921\u0964', 'N')).toBe('\u0924\u0940\u0928 \u092c\u093f\u0932\u094d\u0921, N');
    expect(pageTitle('Checks', 'N')).toBe('Checks, N');
    expect(pageTitle(undefined, 'N')).toBe('N');
  });
});

describe('list row', () => {
  const parts = { plate: h(Plate, { n: 51 }), what: 'Column B3', where: 'second floor', outcome: 'Missing', conf: 'sure', plan: h('i', null, 'plan') };

  it('has the plate, what, where, outcome, confidence and plan in order', () => {
    const markup = render(h(ListRow, { to: '/a/p/51', ...parts }));
    const order = ['class="plate"', 'row-what', 'row-where', 'row-out"><b>Missing</b>', 'row-conf', 'row-plan'].map((n) => markup.indexOf(n));
    expect(order.every((i) => i > -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(markup.startsWith('<li><a href="/a/p/51" class="row">')).toBe(true);
    expect(markup).not.toContain('aria-current');
  });

  it('writes data-n on the link and on the button', () => {
    expect(render(h(ListRow, { to: '/a/p/51', dataN: 51, ...parts }))).toContain('<a href="/a/p/51" class="row" data-n="51">');
    expect(render(h(ListRow, { onClick: () => undefined, dataN: 51, ...parts }))).toContain('<button type="button" class="row" data-n="51">');
    expect(render(h(ListRow, { to: '/x', ...parts }))).not.toContain('data-n');
  });

  it('marks the current row, and is a button with only onClick', () => {
    expect(render(h(ListRow, { to: '/x', current: true, ...parts }))).toContain('aria-current="true"');
    const button = render(h(ListRow, { onClick: () => undefined, ...parts }));
    expect(button.startsWith('<li><button type="button" class="row">')).toBe(true);
  });

  it('has no confidence span without conf, and the head has two spans', () => {
    expect(render(h(ListRow, { to: '/x', plate: 'p', what: 'w', outcome: 'o' }))).not.toContain('row-conf');
    expect(render(h(ListHead, { left: 'Findings', right: '75' }))).toBe('<div class="list-head"><span>Findings</span><span>75</span></div>');
  });
});

describe('strip', () => {
  const items = [{ n: 51 }, { n: 2, cannot: true }, { n: 56 }];

  it('is three links, the current one marked, a cannot one flagged', () => {
    const markup = render(h(Strip, { items, current: 2, to: (n: number) => `#f${n}` }));
    expect(markup.match(/<a /g)).toHaveLength(3);
    expect(tagWith(markup, 'href="#f2"')).toContain('aria-current="true"');
    expect(tagWith(markup, 'href="#f2"')).toContain('data-cannot=""');
    expect(tagWith(markup, 'href="#f51"')).not.toContain('aria-current');
    expect(tagWith(markup, 'href="#f51"')).not.toContain('data-cannot');
    expect(markup).toContain('<span>51</span>');
  });

  it('is labelled in both languages and links to # without `to`', () => {
    expect(render(h(Strip, { items }))).toContain(`aria-label="${WORDS.stripAria.en}"`);
    expect(render(h(Strip, { items }), 'hi')).toContain(`aria-label="${WORDS.stripAria.hi}"`);
    expect(render(h(Strip, { items, onPick: () => undefined }))).toContain('href="#"');
    expect(render(h(Strip, { items, label: 'Own' }))).toContain('aria-label="Own"');
  });
});

describe('switch', () => {
  it('has two buttons and the chosen one is pressed', () => {
    const markup = render(h(Switch<'site' | 'drawing'>, { label: 'View', value: 'site', onChange: () => undefined, options: [{ value: 'site', label: 'Site' }, { value: 'drawing', label: 'Drawing' }] }));
    expect(markup.startsWith('<div class="switch" role="group" aria-label="View">')).toBe(true);
    expect(markup.match(/<button /g)).toHaveLength(2);
    expect(markup).toContain('aria-pressed="true">Site</button>');
    expect(markup).toContain('aria-pressed="false">Drawing</button>');
  });
});

describe('the model is quoted and named', () => {
  it('names the model before its words and puts the words inside <q>', () => {
    const en = render(h(SaidByModel, { model: 'gemini-3.5-flash', children: 'A column stands here.' }));
    expect(en).toContain('<span class="said-who">gemini-3.5-flash saw:</span>');
    expect(en).toContain('<q>A column stands here.</q>');
    const hi = render(h(SaidByModel, { model: 'gemini-3.5-flash', lang: 'hi', children: 'x' }), 'hi');
    expect(hi).toContain('<span class="said-who">gemini-3.5-flash \u0928\u0947 \u0926\u0947\u0916\u093e:</span>');
    expect(hi).toContain('<q lang="hi">x</q>');
  });

  it('does not render the model\'s words as HTML', () => {
    expect(render(h(SaidByModel, { model: 'm', children: '<b>x</b>' }))).toContain('&lt;b&gt;x&lt;/b&gt;');
  });

  it('puts severity, reason and standard after the table\'s name', () => {
    const markup = render(h(SaidByTable, { severity: 'High severity.', why: 'Load path.', standard: 'IS 456' }));
    expect(markup).toContain('From the rule table:</span><span><b>High severity.</b> Load path. IS 456</span>');
    expect(render(h(SaidByTable, { severity: 'x' }), 'hi')).toContain(WORDS.saidTable.hi);
  });

  it('tight: the table\'s name shares the line with the severity, why and standard in their own spans', () => {
    const markup = render(h(SaidByTable, { tight: true, severity: 'High severity.', why: 'Load path.', standard: 'IS 456' }));
    expect(markup).toBe('<p class="said said--tight"><span class="said-who said-inline">From the rule table:</span> <b>High severity.</b><span class="said-why">Load path.</span><span class="said-std">IS 456</span></p>');
    expect(render(h(SaidByTable, { tight: true, severity: 'x' }))).not.toContain('said-why');
    expect(render(h(SaidByModel, { model: 'm', tight: true, children: 'x' }))).toContain('<p class="said said--tight">');
  });

  it('Said without quote is a plain span', () => {
    expect(render(h(Said, { who: 'Who:', children: 'Words' }))).toBe('<p class="said"><span class="said-who">Who:</span><span>Words</span></p>');
  });
});

describe('notice, field, details, message', () => {
  it('a notice is a paragraph, an alert only when asked', () => {
    expect(render(h(Notice, { children: 'No model.' }))).toBe('<p class="notice">No model.</p>');
    expect(render(h(Notice, { alert: true, children: 'x' }))).toBe('<p class="notice" role="alert">x</p>');
  });

  it('a field is a label over the screen\'s own control', () => {
    expect(render(h(Field, { label: 'Name', children: h('input', { name: 'n' }) }))).toBe('<label class="field"><span>Name</span><input name="n"/></label>');
  });

  it('details are closed unless open, with dt and dd for each row', () => {
    const markup = render(h(More, { summary: 'The record', rows: [['Model', 'm'], ['Time', '96 s']] }));
    expect(markup).toBe('<details class="more"><summary>The record</summary><dl><dt>Model</dt><dd>m</dd><dt>Time</dt><dd>96 s</dd></dl></details>');
    expect(render(h(More, { summary: 's', open: true }))).toContain('<details class="more" open="">');
  });

  it('a message read has no frame, an edited one has the field edge', () => {
    const read = render(h(Message, { to: 'To the site team', lang: 'en', children: 'Text' }));
    expect(read).toBe('<div class="msg"><p class="msg-to">To the site team</p><p class="msg-text" lang="en">Text</p></div>');
    expect(read).not.toContain('msg--field');
    const edit = render(h(Message, { to: 'Draft', field: true, children: h('textarea', { defaultValue: 'Text' }) }));
    expect(edit).toBe('<div class="msg msg--field"><p class="msg-to">Draft</p><textarea>Text</textarea></div>');
  });
});

describe('format', () => {
  it('writes rupees, seconds and the WhatsApp link', () => {
    expect(rupees(3.97)).toBe('\u20b93.97');
    expect(rupees(1234)).toBe('\u20b91,234');
    expect(seconds(96000)).toBe('96 s');
    expect(whatsappLink('a b')).toBe('https://wa.me/?text=a%20b');
  });
});
