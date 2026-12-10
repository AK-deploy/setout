import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { CheckProblem } from '../../check/problem';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { ProblemBody, ProblemFoot, ProblemKeys } from './ProblemBody';

function render(node: ReactElement, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

const noop = () => undefined;
const count = (markup: string, needle: string): number => markup.split(needle).length - 1;

/** The opening tag that carries `needle`, whole. */
function tagWith(markup: string, needle: string): string {
  const at = markup.indexOf(needle);
  if (at < 0) return '';
  return markup.slice(markup.lastIndexOf('<', at), markup.indexOf('>', at) + 1);
}

const refused: CheckProblem = { kind: 'refused', code: 'no_code', message: 'No sheet.' };

describe('what happened and what to do', () => {
  it('is the page’s one heading and a line for each thing to do', () => {
    const markup = render(h(ProblemBody, { problem: refused, at: 'photo' }));
    expect(markup).toContain('<div class="state-page"><section class="state" role="alert"><h1 class="state-what">No QR sheet was found in this photo.</h1>');
    expect(markup).toContain('<p>Take it again with the sheet fully in view, in focus.</p>');
    expect(tagWith(markup, 'class="state-what"')).not.toContain('lang=');
    expect(count(markup, '<h1')).toBe(1);
    expect(render(h(ProblemBody, { problem: refused, at: 'photo' }), 'hi')).toContain('इस फ़ोटो में कोई QR शीट नहीं मिली।');
  });

  it('marks the server’s sentence as English', () => {
    const desk: CheckProblem = { kind: 'refused', code: 'desk_sheet', message: 'This is a desk sheet. Open it from the sheets page.' };
    const markup = render(h(ProblemBody, { problem: desk, at: 'photo' }), 'hi');
    expect(markup).toContain('<h1 class="state-what" lang="en">This is a desk sheet.</h1>');
    expect(count(markup, '<p lang="en">')).toBe(1);
    expect(count(markup, 'lang="en"')).toBe(2);
  });

  it('says nothing is in view, on the site', () => {
    const markup = render(h(ProblemBody, { problem: { kind: 'unsent', reason: 'nothing_in_view' }, at: 'site' }));
    expect(markup).toContain('Nothing in this scope is in view from here.');
    expect(markup).toContain('Turn towards the building, or choose another scope or floor.');
  });
});

describe('the keys', () => {
  const keys = (problem: CheckProblem, at: 'live' | 'site' | 'photo', extra: { onExample?: () => void } = {}, lang: UiLanguage = 'en') =>
    render(h(ProblemKeys, { problem, at, onMain: noop, ...extra }), lang);

  it('puts Checks before the inked Check again, with no pictogram', () => {
    const markup = keys({ kind: 'stopped' }, 'site');
    expect(tagWith(markup, 'href="/checks"')).toContain('class="key"');
    expect(markup).toContain('<span>Checks</span>');
    expect(markup).toContain('<button type="button" class="key key--ink"><span>Check again</span></button>');
    expect(markup.indexOf('Checks')).toBeLessThan(markup.indexOf('Check again'));
    expect(markup).not.toContain('<svg');
  });

  it('leads the one key with the station on the site', () => {
    const markup = keys({ kind: 'unsent', reason: 'nothing_in_view' }, 'site');
    expect(count(markup, 'class="key')).toBe(1);
    expect(markup).toContain('class="key key--ink"');
    expect(markup).toContain('Check again');
    expect(markup).toContain('pg-station');
  });

  it('puts See an example before Take another, and Take another alone without it', () => {
    const both = keys(refused, 'photo', { onExample: noop });
    expect(both.indexOf('See an example')).toBeGreaterThan(-1);
    expect(both.indexOf('See an example')).toBeLessThan(both.indexOf('Take another'));
    expect(both).not.toContain('<svg');
    const alone = keys(refused, 'photo');
    expect(alone).toContain('Take another');
    expect(alone).not.toContain('See an example');
    expect(alone).toContain('pg-retake');
  });

  it('says Back, with its pictogram, for a failure that has nothing else to do', () => {
    const markup = keys({ kind: 'server', status: 500, message: 'x' }, 'site');
    expect(count(markup, 'class="key')).toBe(1);
    expect(markup).toContain('<span>Back</span>');
    expect(markup).toContain('pg-back');
  });
});

describe('the foot', () => {
  it('is the action row of a title block, alone', () => {
    const markup = render(h(ProblemFoot, { problem: refused, at: 'photo', onMain: noop, onExample: noop }));
    expect(markup).toContain('<footer class="tb">');
    expect(count(markup, 'class="tb-act"')).toBe(1);
    expect(markup).not.toContain('class="tb-info"');
    expect(markup.indexOf('See an example')).toBeLessThan(markup.indexOf('Take another'));
    for (const old of ['class="foot', 'class="btn', 'cap-page']) expect(markup).not.toContain(old);
  });
});
