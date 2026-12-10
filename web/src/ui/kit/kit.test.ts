import { readFileSync } from 'node:fs';
import { createElement as h, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BRAND } from '../../../../shared/brand';
import { WORDS } from '../../../../shared/words';
import { ApiFailure } from '../../lib/api';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import {
  BOARD, ErrorBoundary, FailureState, INK, LoadingState, MAGENTA, Message, NotFoundState, Notice, OfflineState, PAPER, PEN, ServerState, StatePage, cx, pageTitle, rupees, seconds, whatsappLink,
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

describe('page title', () => {
  it('drops one closing full stop before the name', () => {
    expect(pageTitle('Same sealed cases, three builds.', 'Setout: x')).toBe('Same sealed cases, three builds, Setout: x');
    expect(pageTitle('\u0924\u0940\u0928 \u092c\u093f\u0932\u094d\u0921\u0964', 'N')).toBe('\u0924\u0940\u0928 \u092c\u093f\u0932\u094d\u0921, N');
    expect(pageTitle('Checks', 'N')).toBe('Checks, N');
    expect(pageTitle(undefined, 'N')).toBe('N');
  });
});

describe('notice and message', () => {
  it('a notice is a paragraph, an alert only when asked', () => {
    expect(render(h(Notice, { children: 'No model.' }))).toBe('<p class="notice">No model.</p>');
    expect(render(h(Notice, { alert: true, children: 'x' }))).toBe('<p class="notice" role="alert">x</p>');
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
