import { readFileSync } from 'node:fs';
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LanguageProvider } from '../../lib/i18n';
import { CameraStations, CodeMarks, SightLine, type CodeState } from './CameraMarks';
import { shotPage } from './testing/shot';

const css = readFileSync(new URL('./camera-marks.css', import.meta.url), 'utf8');
const centre: [number, number] = [700, 620];
const box: [number, number, number, number] = [806, 568, 978, 712];

const inSvg = (node: ReactElement): string => renderToStaticMarkup(createElement('svg', null, node));
const marks = (state: CodeState, extra: Partial<Parameters<typeof CodeMarks>[0]> = {}): string =>
  inSvg(createElement(CodeMarks, { state, centre, box, ...extra }));
const stations = (seen: [boolean, boolean], lang: 'en' | 'hi' = 'en'): string =>
  renderToStaticMarkup(createElement(LanguageProvider, { initial: lang, children: createElement(CameraStations, { seen }) }));
const count = (s: string, re: RegExp): number => s.match(re)?.length ?? 0;
const paths = (s: string, cls: string): string[] => [...s.matchAll(new RegExp(`<path class="${cls}" d="([^"]*)"`, 'g'))].map((m) => m[1] as string);

describe('CodeMarks', () => {
  it('search: four open ticks of arm 23, 67 px either side of the centre in one fix group, no dot', () => {
    const m = marks('search');
    expect(m).toContain('class="find find--search"');
    expect(count(m, /class="fix"/g)).toBe(1);
    expect(m).toContain('translate(700 620)');
    expect(paths(m, 'fc')).toEqual(paths(m, 'fl'));
    expect(paths(m, 'fl')).toHaveLength(4);
    expect(paths(m, 'fl')[0]).toBe('M0 23V0H23');
    for (const at of ['-67 -67', '67 -67', '67 67', '-67 67']) expect(m).toContain(`translate(${at})`);
    expect(m).not.toContain('<circle');
  });

  it('found: four corners of arm 17 at the box, each set out from the open square, and a dot that lands', () => {
    const m = marks('found');
    expect(m).toContain('class="find find--found"');
    expect(paths(m, 'fl')).toHaveLength(4);
    expect(paths(m, 'fl')[0]).toBe('M0 17V0H17');
    expect(m).toContain('translate(806 568)');
    expect(m).toContain('translate(978 712)');
    expect(count(m, /class="tkc"/g)).toBe(4);
    expect(m).toContain('--fx:calc(-106px + -67px * var(--k, 1))');
    expect(m).toContain('--fy:calc(52px + -67px * var(--k, 1))');
    expect(count(m, /<circle/g)).toBe(3);
    for (const r of [11, 8.5, 5.5]) expect(m).toContain(`r="${r}"`);
    expect(m).toContain('translate(892 640)');
    expect(m).toContain('class="a-land"');
    expect(m).toContain('--d:320ms');
  });

  it('found: the dot goes where it is given', () => {
    expect(marks('found', { at: [900, 650] })).toContain('translate(900 650)');
  });

  it('found without motion: no set-out group, no landing', () => {
    const m = marks('found', { animate: false });
    expect(m).not.toContain('tkc');
    expect(m).not.toContain('a-land');
    expect(count(m, /<circle/g)).toBe(3);
  });

  it('held: the same solid corners with no motion, and the dot is an open ring', () => {
    const m = marks('held');
    expect(m).toContain('find--held');
    expect(paths(m, 'fl')).toHaveLength(4);
    expect(paths(m, 'fl')[0]).toBe('M0 17V0H17');
    expect(m).not.toContain('tkc');
    expect(m).not.toContain('a-land');
    expect(count(m, /class="rd-(case|paper) rd-o" r="9"/g)).toBe(2);
    expect(count(m, /<circle/g)).toBe(2);
  });

  it('lost: broken corners (a short L and two dashes), the casing running 2 px on, and no dot', () => {
    const m = marks('lost');
    const fl = paths(m, 'fl');
    const fc = paths(m, 'fc');
    expect(fl).toHaveLength(4);
    expect(fl[0]).toBe('M0 10V0H10M0 21V31M21 0H31');
    expect(fc[0]).toBe('M0 12V0H12M0 19V33M19 0H33');
    for (const d of fl) expect(count(d, /M/g)).toBe(3);
    expect(m).not.toContain('<circle');
    expect(m).not.toContain('tkc');
  });

  it('draws nothing when the state lacks its place', () => {
    expect(inSvg(createElement(CodeMarks, { state: 'found', centre }))).toBe('<svg></svg>');
    expect(inSvg(createElement(CodeMarks, { state: 'held' }))).toBe('<svg></svg>');
    expect(inSvg(createElement(CodeMarks, { state: 'lost' }))).toBe('<svg></svg>');
    expect(inSvg(createElement(CodeMarks, { state: 'search', box }))).toBe('<svg></svg>');
  });

  it('every casing comes before its paper line', () => {
    for (const s of ['search', 'found', 'held', 'lost'] as const) {
      const m = marks(s);
      expect(count(m, /<path class="fc"/g)).toBe(count(m, /<path class="fl"/g));
      expect([...m.matchAll(/<path class="(fc|fl)"/g)].map((x) => x[1]).join('')).toBe('fcfl'.repeat(4));
      if (s !== 'search' && s !== 'lost') expect(m.indexOf('rd-case')).toBeLessThan(m.indexOf('rd-paper'));
    }
  });
});

describe('CameraStations', () => {
  it('neither seen: two open stations, two tags lettered 1 and 2, no arc, no button', () => {
    const m = stations([false, false]);
    expect(m).toContain('class="cam-st"');
    expect(m).not.toContain('is-done');
    expect(m).not.toContain('c-tick');
    expect(count(m, /<circle class="cs-d"/g)).toBe(2);
    expect(count(m, /<rect x="-13" y="-13" width="26" height="26"/g)).toBe(2);
    expect(m).toContain('<text y="1">1</text>');
    expect(m).toContain('<text y="1">2</text>');
    expect(m).not.toContain('c-move');
    expect(m).not.toContain('<button');
  });

  it('station 1 seen: one done with a landing tick, the arc drawn twice, its arrowhead and the press', () => {
    const m = stations([true, false]);
    expect(count(m, /is-done/g)).toBe(1);
    expect(m).toContain('class="c-tick a-land"');
    expect(count(m, /class="c-move"/g)).toBe(1);
    expect(count(m, /a-draw/g)).toBe(2);
    expect(m).toContain('--d:240ms');
    expect(m).toContain('--t:400ms');
    expect(m).toContain('--d:620ms');
    expect(m).not.toContain('scale(-1 1)');
    expect(m).toContain('class="cam-go"');
    expect(m).toContain('aria-label="Station 2: move right"');
    expect(stations([true, false], 'hi')).toContain('aria-label="स्टेशन 2: दाईं ओर जाएँ"');
  });

  it('station 2 seen: the arc is mirrored and the press is on the left', () => {
    const m = stations([false, true]);
    expect(count(m, /is-done/g)).toBe(1);
    expect(m).toContain('<g transform="translate(328 0) scale(-1 1)"><g class="c-move">');
    expect(m).toContain('class="cam-go is-left"');
    expect(m).toContain('aria-label="Station 1: move left"');
    expect(stations([false, true], 'hi')).toContain('aria-label="स्टेशन 1: बाईं ओर जाएँ"');
  });

  it('both seen: two done, no arc, no button, and they leave', () => {
    const m = stations([true, true]);
    expect(count(m, /is-done/g)).toBe(2);
    expect(m).not.toContain('c-move');
    expect(m).not.toContain('<button');
    expect(m).toContain('class="cam-st is-leaving"');
  });

  it('the svg is hidden from a screen reader and the root is not', () => {
    const m = stations([true, false]);
    expect(m).toMatch(/^<div class="cam-st"[^>]*>/);
    expect(m).not.toMatch(/^<div[^>]*aria-hidden/);
    expect(m).toContain('<svg viewBox="0 0 328 96" aria-hidden="true" focusable="false">');
  });
});

describe('SightLine', () => {
  it('two paths with the same d that stops 16 px before the end', () => {
    const m = renderToStaticMarkup(createElement(SightLine, { from: [0, 0], to: [100, 0] }));
    expect(m).toContain('<svg class="cam-sight" aria-hidden="true" focusable="false">');
    expect(paths(m.replace(/ pathLength="1" style="[^"]*"/g, ''), 'sl-case a-draw')).toEqual(['M0.0 0.0L84.0 0.0']);
    expect(count(m, /d="M0\.0 0\.0L84\.0 0\.0"/g)).toBe(2);
    expect(count(m, /pathLength="1"/g)).toBe(2);
    expect(m.indexOf('sl-case')).toBeLessThan(m.indexOf('class="sl '));
  });

  it('300 ms by default, 640 ms after the arc, and still when it is not animated', () => {
    expect(renderToStaticMarkup(createElement(SightLine, { from: [0, 0], to: [100, 0] }))).toContain('--d:300ms');
    expect(renderToStaticMarkup(createElement(SightLine, { from: [0, 0], to: [100, 0], delayMs: 640 }))).toContain('--d:640ms');
    const still = renderToStaticMarkup(createElement(SightLine, { from: [0, 0], to: [100, 0], animate: false }));
    expect(still).not.toContain('a-draw');
    expect(still).not.toContain('--d');
  });
});

describe('the sheet', () => {
  it('holds no colour, no endless motion and no opacity', () => {
    expect(css).not.toContain('#');
    expect(css).not.toContain('infinite');
    expect(css).not.toContain('opacity');
    expect(css).not.toMatch(/\b(rgb|hsl)a?\(/);
  });

  it('has three keyframes that change only transform, visibility and clip-path', () => {
    const frames = [...css.matchAll(/@keyframes ([\w-]+) \{(.*)\}/g)];
    expect(frames.map((f) => f[1])).toEqual(['cm-close', 'cm-leave', 'cm-lay']);
    for (const [, , body] of frames) {
      const props = [...(body as string).matchAll(/([\w-]+):/g)].map((p) => p[1]);
      for (const p of props) expect(['transform', 'visibility', 'clip-path']).toContain(p);
    }
  });

  it('gives every paper mark over the picture its ink casing', () => {
    const rule = (sel: string): string => css.split('\n').find((l) => l.startsWith(`${sel} {`)) ?? '';
    const pairs: [string, string][] = [
      ['.find .fl', '.find .fc'],
      ['.cam-st .c-st', '.cam-st .cs'],
      ['.cam-st .c-arc', '.cam-st .cs'],
      ['.cam-st .c-arw', '.cam-st .cs'],
      ['.cam-dot .rd-paper', '.cam-dot .rd-case'],
    ];
    for (const [paper, casing] of pairs) {
      expect(rule(paper)).toContain('var(--paper)');
      expect(rule(casing)).toContain('var(--ink)');
    }
    // every rule that draws in paper over the picture is one of those
    const paperRules = css.split('\n').filter((l) => l.includes('var(--paper)') && /^\.(find|cam-st|cam-dot)/.test(l)).map((l) => l.split(' {')[0]);
    for (const sel of paperRules) {
      const base = (sel as string).replace(/\.is-done|\.rd-o/g, '');
      expect(['.find .fl', '.cam-st .c-st', '.cam-st .c-arc', '.cam-st .c-arw', '.cam-st .c-sd', '.cam-st .c-tag rect', '.cam-dot .rd-paper']).toContain(base);
    }
  });
});

describe('a page to look at', () => {
  it('writes camera.html when DRAW_SHOT_DIR is set', () => {
    const svg = (state: CodeState): string =>
      `<svg viewBox="270 -230 860 1700" style="--k: 2.39; width: 100%; height: auto; display: block; background: var(--ink)">${renderToStaticMarkup(
        createElement(CodeMarks, { state, centre, box, ...(state === 'found' || state === 'held' ? { at: [892, 640] as [number, number] } : {}) }),
      )}</svg>`;
    const body: string =
      `<div class="go" style="background: var(--ink)">` +
      (['search', 'found', 'held', 'lost'] as const).map(svg).join('') +
      `<div style="position: relative; height: 130px">${stations([true, false])}</div>` +
      `<div style="position: relative; height: 130px">${stations([false, false])}</div></div>`;
    shotPage('camera', body, ['web/src/styles/system.css', 'web/src/ui/draw/camera-marks.css']);
    expect(body).toContain('cam-st');
  });
});
