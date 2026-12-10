import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WAIT_EXPECTED_MS, WaitString, waitTotalMs } from './WaitString';
import { shotPage } from './testing/shot';

const css = readFileSync(new URL('./wait.css', import.meta.url), 'utf8');
const source = readFileSync(new URL('./WaitString.tsx', import.meta.url), 'utf8');
const draw = (props: Record<string, unknown>, ...kids: unknown[]): string =>
  renderToStaticMarkup(createElement(WaitString, props as never, ...(kids as never[])));

describe('waitTotalMs', () => {
  it('is the whole length of the animation', () => {
    expect(waitTotalMs(30000)).toBe(39333);
    expect(waitTotalMs(90000)).toBe(118000);
  });
});

describe('WaitString markup', () => {
  it('is one aria-hidden part with a line and a string', () => {
    const m = draw({ expectedMs: 30000 });
    expect(m.match(/class="prog"/g)?.length).toBe(1);
    expect(m).toContain('aria-hidden="true"');
    expect(m).toContain('<div class="ln">');
    expect(m).toMatch(/<b class="lf" style="--t:39333ms"><\/b>/);
    expect(draw({ expectedMs: 90000 })).toContain('--t:118000ms');
  });

  it('renders children inside the line, after the string', () => {
    const m = draw({ expectedMs: 30000 }, createElement('i', { className: 'peg' }));
    expect(m.indexOf('class="lf"')).toBeGreaterThan(-1);
    expect(m.indexOf('class="peg"')).toBeGreaterThan(m.indexOf('class="lf"'));
    expect(m.indexOf('class="peg"')).toBeLessThan(m.lastIndexOf('</div></div>'));
  });

  it('holds no digit outside the style and no text', () => {
    const m = draw({ expectedMs: 30000 }).replace(/style="[^"]*"/g, '');
    expect(m).not.toMatch(/\d/);
    expect(m.replace(/<[^>]*>/g, '')).toBe('');
  });

  it('done in a static render still gives the plain string (the closing is an effect)', () => {
    const m = draw({ expectedMs: 30000, done: true });
    expect(m).toContain('class="lf"');
    expect(m).not.toContain('is-closing');
  });
});

describe('the sheet', () => {
  it('holds one lf-time with its three stops and nothing else that moves', () => {
    expect(css.match(/@keyframes lf-time/g)?.length).toBe(1);
    const block = css.match(/@keyframes lf-time \{(.*)\}\s*\n/)?.[1] ?? '';
    expect(block).toContain('0% { clip-path: inset(0 100% 0 0); }');
    expect(block).toContain('76.27% { clip-path: inset(0 10% 0 0); }');
    expect(block).toContain('100% { clip-path: inset(0 3% 0 0); }');
    expect(css).not.toContain('infinite');
    expect(css).not.toContain('#');
    expect(css).not.toContain('opacity');
    expect(css).not.toContain('transition: all');
    expect(css.match(/transition:/g)?.length).toBe(1);
    expect(css).toContain('transition: clip-path 240ms linear');
    expect(css.match(/240ms/g)?.length).toBe(1);
  });

  it('keeps its real speed under reduced motion', () => {
    const rm = css.match(/@media \(prefers-reduced-motion: reduce\) \{[^\n]*\}/)?.[0] ?? '';
    expect(rm).toContain('var(--t)');
    expect(css).not.toContain('1ms');
  });

  it('writes no duration as seconds or over 400 ms', () => {
    for (const m of css.matchAll(/(\d+)ms/g)) expect(Number(m[1])).toBeLessThanOrEqual(400);
    expect(css).not.toMatch(/\b\d+(\.\d+)?s\b/);
  });
});

describe('the props are the ones the check workstream builds on', () => {
  it('names expectedMs, done, onClosed and children, and neither full nor ms?:', () => {
    for (const p of ['expectedMs', 'done', 'onClosed', 'children']) expect(source).toContain(p);
    expect(source).not.toContain('full');
    expect(source).not.toContain('ms?:');
  });
});

describe('a wait nobody measured is drawn against 30 s', () => {
  it('uses the design figure', () => {
    expect(WAIT_EXPECTED_MS).toBe(30000);
    expect(renderToStaticMarkup(createElement(WaitString))).toContain('--t:39333ms');
  });
});

describe('the still page', () => {
  it('writes wait.html when DRAW_SHOT_DIR is set', () => {
    const run = renderToStaticMarkup(createElement(WaitString, { expectedMs: 30000 }));
    const held = run.replace('style="', 'style="animation-delay:-12s;');
    shotPage('wait', `<div class="go"><div style="padding:24px 12px">${run}</div><div style="padding:24px 12px">${held}</div></div>`, ['web/src/ui/draw/wait.css']);
  });
});
