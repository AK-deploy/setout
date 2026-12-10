import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LanguageProvider } from '../../lib/i18n';
import { shotPage } from '../draw/testing/shot';
import { CodeTicks } from './CodeTicks';
import { centreOf, cornersOf, openBox } from './ticks';
import type { Lock } from './session';

const render = (lock: Lock): string =>
  renderToStaticMarkup(createElement(LanguageProvider, { initial: 'en', children: createElement(CodeTicks, { lock }) }));

const count = (s: string, re: RegExp): number => s.match(re)?.length ?? 0;
const paths = (s: string, cls: string): string[] => [...s.matchAll(new RegExp(`<path class="${cls}" d="([^"]*)"`, 'g'))].map((m) => m[1] as string);
const circles = (s: string): { cls: string; r: string }[] =>
  [...s.matchAll(/<circle class="([^"]*)" r="([^"]*)"/g)].map((m) => ({ cls: m[1] as string, r: m[2] as string }));

describe('CodeTicks', () => {
  it('searching: four open ticks, no dot', () => {
    const m = render('searching');
    expect(count(m, /<svg /g)).toBe(1);
    expect(m).toContain('class="cam-over is-searching"');
    expect(m).toContain('aria-hidden="true"');
    expect(count(m, /class="tkc"/g)).toBe(4);
    expect(paths(m, 'fc')).toEqual(paths(m, 'fl'));
    expect(paths(m, 'fl')).toHaveLength(4);
    expect(paths(m, 'fl')[0]).toBe('M0 24V0H24');
    expect(m).not.toContain('rd-red');
    expect(m).not.toContain('rd-o');
    expect(m).not.toContain('<circle');
  });

  it("found: the ticks at the code's size and the red dot", () => {
    const m = render('locked');
    expect(m).toContain('is-locked');
    expect(paths(m, 'fl')).toHaveLength(4);
    expect(paths(m, 'fl')[0]).toBe('M0 17V0H17');
    expect(m).toContain('class="cam-dot"');
    expect(m).toMatch(/class="cam-dot-in"><circle class="rd-case" r="11"><\/circle><circle class="rd-paper" r="8.5"><\/circle><circle class="rd-red" r="5.5"><\/circle>/);
  });

  it('held: the dot is an open ring', () => {
    const m = render('held');
    expect(m).toContain('is-held');
    expect(count(m, /class="[^"]*rd-o"/g)).toBe(2);
    expect(circles(m)).toEqual([
      { cls: 'rd-case rd-o', r: '9' },
      { cls: 'rd-paper rd-o', r: '9' },
    ]);
    expect(m).not.toContain('rd-red');
    expect(paths(m, 'fl')[0]).toBe('M0 17V0H17');
  });

  it('lost: broken ticks, no dot', () => {
    const m = render('lost');
    expect(m).toContain('is-lost');
    expect(paths(m, 'fc')[0]).toBe('M0 12V0H12M0 19V33M19 0H33');
    expect(paths(m, 'fl')[0]).toBe('M0 10V0H10M0 21V31M21 0H31');
    expect(m).not.toContain('<circle');
    expect(m).not.toContain('cam-dot');
  });

  it('paper is never alone over the picture', () => {
    for (const lock of ['searching', 'locked', 'held', 'lost'] as const) {
      const m = render(lock);
      expect(count(m, /<path class="fc"/g)).toBe(4);
      // every paper path directly follows its casing
      expect(count(m, /<path class="fc" d="[^"]*"><\/path><path class="fl" d="/g)).toBe(4);
      const cs = paths(m, 'fc');
      const ls = paths(m, 'fl');
      ls.forEach((l, i) => expect(cs[i]!.length).toBeGreaterThanOrEqual(l.length));
      const cl = circles(m);
      cl.forEach((c, i) => {
        if (c.cls.startsWith('rd-paper')) expect(cl[i - 1]?.cls.startsWith('rd-case')).toBe(true);
      });
    }
  });

  it('draws nothing but the marks: no word, no colour, no state set while placing', () => {
    const src = readFileSync(new URL('./CodeTicks.tsx', import.meta.url), 'utf8');
    for (const lock of ['searching', 'locked', 'held', 'lost'] as const) expect(render(lock)).not.toMatch(/<text|<title|aria-label|>[A-Za-z]/);
    expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
    const place = src.slice(src.indexOf('place(box, view)'), src.indexOf('[],', src.indexOf('place(box, view)')));
    expect(place).not.toMatch(/\bset(?!Attribute)[A-Z]\w*\(/);
    const draw = src.slice(src.indexOf('const draw ='), src.indexOf('useImperativeHandle('));
    expect(draw).not.toMatch(/\bset(?!Attribute)[A-Z]\w*\(/);
  });

  it('the closing animation of the code marks never reaches the ticks, whose own transform stands', () => {
    const marks = readFileSync(new URL('../draw/camera-marks.css', import.meta.url), 'utf8');
    const cam = readFileSync(new URL('./cam.css', import.meta.url), 'utf8');
    expect(marks).toMatch(/\.go \.find \.tkc \{ animation: cm-close/);
    expect(cam).toMatch(/\.s6c \.cam-over \.find \.tkc \{ animation: none; \}/);
  });

  it('writes a still page of the four states', () => {
    const view = { width: 360, height: 300 };
    const at: [number, number, number, number] = [96, 80, 216, 200];
    const states: Lock[] = ['searching', 'locked', 'held', 'lost'];
    const cell = (lock: Lock): string => {
      const box = lock === 'searching' ? openBox(view.width, view.height) : at;
      let m = render(lock);
      let i = 0;
      m = m.replace(/class="tkc"/g, () => {
        const [x, y] = cornersOf(box)[i++ % 4]!;
        return `class="tkc" style="transform:translate(${x}px, ${y}px)"`;
      });
      const [cx, cy] = centreOf(box);
      m = m.replace('class="cam-dot"', `class="cam-dot" style="transform:translate(${cx}px, ${cy}px)"`);
      m = m.replace('<svg ', `<svg viewBox="0 0 ${view.width} ${view.height}" `);
      return `<div class="page s6c" style="min-height:0"><div class="cam" style="height:300px;min-height:0;background:var(--ink)">${m}</div></div>`;
    };
    shotPage('ticks', states.map(cell).join(''), ['web/src/styles/system.css', 'web/src/ui/draw/camera-marks.css', 'web/src/ui/capture/cam.css']);
    expect(states.map(cell).join('')).toContain('translate(');
  });
});
