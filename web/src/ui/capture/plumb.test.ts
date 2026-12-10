import { readFileSync } from 'node:fs';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LanguageProvider } from '../../lib/i18n';
import { shotPage } from '../draw/testing/shot';
import { PlumbWait } from './PlumbWait';

const css = readFileSync(new URL('./plumb.css', import.meta.url), 'utf8');
const source = readFileSync(new URL('./PlumbWait.tsx', import.meta.url), 'utf8');

const draw = (props: Record<string, unknown>, lang: 'en' | 'hi' = 'en'): string =>
  renderToStaticMarkup(
    createElement(LanguageProvider, {
      initial: lang,
      children: createElement(PlumbWait, props as never) as ReactNode,
    } as never),
  );

describe('the drawing', () => {
  it('is one status with a nail, a string with a bob, and a timing string with a peg', () => {
    const m = draw({ expectedMs: 30000 });
    expect(m.match(/class="wait"/g)?.length).toBe(1);
    expect(m).toContain('class="wait" role="status"');
    const at = (s: string, from = 0): number => m.indexOf(s, from);
    const sr = at('class="sr"');
    const nail = at('class="bob-n"');
    const hang = at('class="bob-s1"');
    const line = at('class="bob-l"', hang);
    const bob = at('<svg class="bob"', line);
    const prog = at('class="prog"');
    const ln = at('class="ln"', prog);
    const lf = at('class="lf"', ln);
    const peg = at('<svg class="peg"', lf);
    const order = [sr, nail, hang, line, bob, prog, ln, lf, peg];
    expect(order.every((i) => i > -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    for (const c of ['bob-n', 'bob-s1', 'prog']) expect(m).toMatch(new RegExp(`class="${c}"[^>]*aria-hidden="true"|aria-hidden="true"[^>]*class="${c}"`));
  });
});

describe('the words are for a screen reader only', () => {
  const sr = (m: string): string => m.match(/<span class="sr">([^<]*)<\/span>/)?.[1] ?? '';
  it('says Checking, then Answer ready', () => {
    expect(sr(draw({ expectedMs: 30000 }))).toBe('Checking');
    expect(sr(draw({ expectedMs: 30000 }, 'hi'))).toBe('जाँच चल रही है');
    expect(sr(draw({ expectedMs: 30000, done: true }))).toBe('Answer ready');
    expect(sr(draw({ expectedMs: 30000, done: true }, 'hi'))).toBe('जवाब आ गया');
  });

  it('shows no letter and no digit', () => {
    for (const lang of ['en', 'hi'] as const) {
      const bare = draw({ expectedMs: 30000 }, lang).replace(/<span class="sr">[^<]*<\/span>/, '').replace(/<[^>]*>/g, '');
      expect(bare).toBe('');
    }
  });
});

describe('the sheet', () => {
  it('holds no colour value, no loop, no opacity and nothing of the old bar', () => {
    for (const bad of ['#', 'infinite', 'opacity', 'cap-']) expect(css).not.toContain(bad);
  });

  it('swings once, in 1200 ms after 100 ms, and changes only transform', () => {
    const kf = css.match(/@keyframes bob-swing\s*\{((?:[^{}]|\{[^}]*\})*)\}/)?.[1] ?? '';
    const props = [...kf.matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1]);
    expect(props.length).toBeGreaterThan(0);
    expect(new Set(props)).toEqual(new Set(['transform']));
    expect(css).toContain('animation: bob-swing 1200ms ease-in-out 100ms 1 both');
    expect(css.match(/1200ms/g)?.length).toBe(1);
  });
});

describe('no timer of its own', () => {
  it('leaves the time to the string', () => {
    for (const bad of ['setInterval', 'setTimeout', 'Date.now']) expect(source).not.toContain(bad);
  });
});

describe('the still page', () => {
  it('writes the page to look at', () => {
    const markup = draw({ expectedMs: 30000 });
    shotPage(
      'plumb',
      `<div class="page go s2 is-wait" style="height:300px;display:grid">${markup}</div>`,
      ['web/src/styles/system.css', 'web/src/ui/draw/wait.css', 'web/src/ui/capture/plumb.css'],
    );
    expect(markup).toContain('class="wait"');
  });
});
