import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { WaitBand, useElapsed, waitWhat } from './WaitBand';
import { tell } from './words';

function render(node: ReactElement, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

const noop = () => undefined;

function textOf(markup: string, needle: string): string {
  const at = markup.indexOf(needle);
  if (at < 0) return '';
  const open = markup.indexOf('>', at) + 1;
  const tag = /^<(\w+)/.exec(markup.slice(markup.lastIndexOf('<', at)))?.[1] ?? 'p';
  const close = markup.indexOf(`</${tag}>`, open);
  return markup.slice(open, close).replace(/<[^>]*>/g, '');
}

/** The opening tag that carries `needle`, whole. */
function tagWith(markup: string, needle: string): string {
  const at = markup.indexOf(needle);
  if (at < 0) return '';
  return markup.slice(markup.lastIndexOf('<', at), markup.indexOf('>', at) + 1);
}

const count = (markup: string, needle: string): number => markup.split(needle).length - 1;

describe('the wait', () => {
  afterEach(() => vi.useRealTimers());
  const T0 = Date.UTC(2026, 11, 9, 10, 0, 0);
  const wait = (times: readonly number[] | undefined, lang: UiLanguage = 'en') => {
    vi.useFakeTimers();
    vi.setSystemTime(T0);
    return render(h(WaitBand, { what: 'What', startedAt: T0 - 38_000, ...(times ? { times } : {}), onStop: noop }), lang);
  };

  it('counts the seconds and gives the measured range', () => {
    const markup = wait([40, 26, 96]);
    expect(textOf(markup, 'role="timer"')).toBe('38 s');
    expect(textOf(markup, '<span>')).toBe('Checks have taken 26 to 96 s.');
    const bar = tagWith(markup, 'class="cap-prog"');
    expect(bar).toContain('role="progressbar"');
    expect(bar).not.toContain('aria-valuenow');
    expect(tagWith(markup, 'Stop waiting')).toContain('class="btn btn--alt"');
    expect(markup).toContain('>Stop waiting</button>');
    expect(markup.toLowerCase()).not.toContain('sample data');
    expect(wait([40, 26, 96], 'hi')).toContain('जाँचों में 26 से 96 s लगे हैं।');
  });

  it('gives the one measured check when there is no range', () => {
    for (const times of [undefined, [], [40], [50, 50]]) {
      const markup = wait(times);
      expect(textOf(markup, '<span>')).toBe('One measured check of a full view took 96 s.');
      expect(markup.toLowerCase()).not.toContain('sample data');
    }
  });

  it('counts whole seconds from the moment the check was sent', () => {
    vi.useFakeTimers();
    vi.setSystemTime(T0);
    const seen = render(h(function Probe() { return h('i', null, String(useElapsed(T0 - 5_900))); }, null));
    expect(seen).toBe('<i>5</i>');
  });

  it('is the ordinary foot band of a scrolling page when it is not the camera page’s band', () => {
    vi.useFakeTimers();
    vi.setSystemTime(T0);
    const props = { what: 'What', startedAt: T0 - 5_000, onStop: noop };
    expect(tagWith(render(h(WaitBand, props)), '<footer')).toContain('class="foot cap-band"');
    const scrolling = tagWith(render(h(WaitBand, { ...props, band: false })), '<footer');
    expect(scrolling).toContain('class="foot"');
    expect(scrolling).not.toContain('cap-band');
  });

  it('says what the check is doing, without the claim that fails past 16 flags', () => {
    const en = (a: string, _b: string) => a;
    const text = waitWhat(75, en);
    expect(text).toBe('Checking 75 elements, each on its own close-up. It looks a second time at what it flags, up to 16 in one check.');
    expect(text).not.toContain('Anything flagged');
    expect(waitWhat(undefined, en)).toBe('It looks a second time at what it flags, up to 16 in one check.');
    expect(tell((_a, b) => b, ['x {n}', 'y {n}'], { n: 3 })).toBe('y 3');
  });
});
