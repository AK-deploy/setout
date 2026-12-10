import { readFileSync } from 'node:fs';
import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { waitTotalMs } from '../draw/WaitString';
import { shotPage } from '../draw/testing/shot';
import { WaitBand, waitWhat } from './WaitBand';

function render(node: ReactElement, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

const noop = () => undefined;
const band = (lang: UiLanguage = 'en', extra: Record<string, unknown> = {}) =>
  render(h(WaitBand, { what: 'Checking', startedAt: 0, onStop: noop, expectedMs: 12000, ...extra }), lang);

const css = readFileSync(new URL('./wait-band.css', import.meta.url), 'utf8');
const source = readFileSync(new URL('./WaitBand.tsx', import.meta.url), 'utf8');

describe('the band', () => {
  it('is a title block whose top rule carries the string, with one key, Stop', () => {
    const markup = band();
    expect(markup).toContain('<footer class="tb wait-tb">');
    expect(markup).toContain('<div class="wait-rule" role="status">');
    expect(markup).toContain('<span class="sr">Checking</span>');
    expect(markup).toContain('class="prog"');
    expect(markup).toContain('aria-hidden="true"');
    expect(markup).toContain('class="lf"');
    expect(markup).toContain('<div class="tb-act">');
    expect(markup.split('<button').length - 1).toBe(1);
    expect(markup).toContain('class="key"');
    expect(markup).not.toContain('key--ink');
    expect(markup).toContain('<span>Stop</span></button>');
    expect(band('hi')).toContain('<span>रोकें</span></button>');
  });
});

describe('what is gone', () => {
  const bare = (markup: string) => markup.replace(/<span class="sr">[^<]*<\/span>/, '');
  for (const [name, extra] of [['plain', {}], ['with the old props', { times: [40, 26, 96], band: false }]] as const) {
    it(`holds no letter but Stop, no digit and no bar (${name})`, () => {
      const markup = bare(band('en', extra));
      const text = markup.replace(/<[^>]*>/g, '');
      expect(text).toBe('Stop');
      expect(text).not.toMatch(/\d/);
      for (const bad of ['role="timer"', 'role="progressbar"', 'class="cap-', 'class="foot', 'class="btn']) expect(markup).not.toContain(bad);
    });
  }
});

describe('waitWhat', () => {
  it('says Checking, with no count and no second', () => {
    const en = (a: string, _b: string) => a;
    const hi = (_a: string, b: string) => b;
    expect(waitWhat(75, en)).toBe('Checking');
    expect(waitWhat(undefined, en)).toBe('Checking');
    expect(waitWhat(75, hi)).toBe('जाँच चल रही है');
    for (const text of [waitWhat(75, en), waitWhat(undefined, en)]) {
      expect(text).not.toMatch(/\d/);
      expect(text).not.toContain('second');
    }
  });
});

describe("the time is the string's", () => {
  it('has no clock of its own', () => {
    for (const bad of ['setInterval', 'Date.now', 'useElapsed', 'WaitLines']) expect(source).not.toContain(bad);
  });

  it('draws the string over the length given', () => {
    expect(band()).toContain(`--t:${waitTotalMs(12000)}ms`);
  });
});

describe('the sheet', () => {
  it('has no old-look first line, no colour and nothing that runs for ever', () => {
    expect(css.trimStart().startsWith('/* The wait of the camera and photo pages (M13)')).toBe(true);
    for (const bad of ['#', 'infinite']) expect(css).not.toContain(bad);
  });

  it('writes the still page', () => {
    const markup = band();
    expect(markup).toContain('wait-tb');
    shotPage(
      'wait-band',
      `<div class="page go" style="min-height:200px;display:flex;flex-direction:column;justify-content:flex-end">${markup}</div>`,
      ['web/src/styles/system.css', 'web/src/ui/draw/wait.css', 'web/src/ui/capture/wait-band.css'],
    );
  });
});
