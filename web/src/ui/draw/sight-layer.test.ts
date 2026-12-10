import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SightLayer, SightLeader, type SightLayerProps } from './SightLayer';
import { leaderCasing, type Rect4 } from './sight';
import { shotPage } from './testing/shot';

const NAMES = ['1', '2', '3', '4', 'A', 'B', 'C'];
const layer = (props: Partial<SightLayerProps> = {}): string => renderToStaticMarkup(createElement(SightLayer, { names: NAMES, ...props }));
const count = (s: string, needle: string): number => s.split(needle).length - 1;

describe('SightLayer markup', () => {
  it('is hidden from a screen reader and holds the grid from the first frame', () => {
    const m = layer();
    expect(m).toContain('aria-hidden="true"');
    expect(m).toMatch(/<svg class="sg"/);
    expect(count(m, 'class="chain"')).toBe(7);
    expect(count(m, 'class="sg-bub"')).toBe(7);
    for (const n of NAMES) expect(m).toContain(`>${n}</text>`);
  });

  it('draws the reticle as two groups, each with a ring and four hairs', () => {
    const m = layer();
    expect(count(m, 'class="cs"')).toBe(1);
    expect(count(m, 'class="in"')).toBe(1);
    expect(count(m, '<circle class="rg" r="15"')).toBe(2);
    expect(count(m, 'd="M-30 0h14M16 0h14M0 -30v14M0 16v14"')).toBe(2);
  });

  it('draws a tag only when it is given', () => {
    expect(layer()).not.toContain('class="tagb"');
    const m = layer({ tag: { mark: 'B3', level: '+6.450', rows: false, at: [22, -38] } });
    expect(m).toContain('class="tagb"');
    expect(m).toContain('translate(22px, -38px)');
    expect(m).toMatch(/<rect /);
    expect(m).toContain('>B3</text>');
    expect(m).toContain('>+6.450</text>');
    expect(m).toContain('class="tl"');
    expect(m).toContain('class="lvm"');
  });

  it('sets the two-row tag with a rule across it', () => {
    const m = layer({ tag: { mark: 'C2-C3', level: '+6.450', rows: true, at: [22, 0] } });
    expect(m).toMatch(/class="tl" d="M0 0h/);
  });

  it('holds one text for a tag with no level', () => {
    const m = layer({ tag: { mark: 'B3', rows: false, at: [22, -38] } });
    expect(count(m, '<text class="tg"')).toBe(1);
    expect(m).not.toContain('class="tv"');
    expect(m).not.toContain('class="tl"');
    expect(m).not.toContain('class="lvm"');
  });

  it('starts the cue with its two start properties and the go class', () => {
    const m = layer({ cueFrom: { x: 138, y: 128 } });
    expect(m).toContain('is-cue');
    expect(m).toContain('--x0:138px');
    expect(m).toContain('--y0:128px');
    expect(m).not.toContain('sg-go');
    expect(layer({ cueFrom: { x: 1, y: 2 }, go: true })).toContain('sg-go');
  });

  it('shows the ring in three states', () => {
    expect(layer({ rest: true })).toContain('is-rest');
    expect(layer()).not.toContain('is-rest');
    const pressed = layer({ rest: true, press: 1 });
    expect(pressed).toContain('is-press');
    expect(pressed).not.toContain('is-rest');
    expect(layer({ press: 2 })).toContain('is-press');
    const cue = layer({ cueFrom: { x: 1, y: 2 }, rest: true, press: 3 });
    expect(cue).toContain('is-cue');
    expect(cue).not.toContain('is-rest');
    expect(cue).not.toContain('is-press');
  });
});

describe('SightLeader', () => {
  const route: [number, number][] = [
    [100, 100],
    [113, 113],
    [113, 300],
    [60, 300],
  ];
  const leader = (props: Partial<Parameters<typeof SightLeader>[0]> = {}): string =>
    renderToStaticMarkup(createElement(SightLeader, { route, ...props }));

  it('renders nothing with no route', () => {
    expect(renderToStaticMarkup(createElement(SightLeader, {}))).toBe('');
  });

  it('draws one path and the dot on the last point', () => {
    const m = leader();
    expect(count(m, 'class="ld"')).toBe(1);
    expect(m).toContain('pathLength="1"');
    expect(m).toMatch(/class="ld" pathLength="1" d="M100 100L113 113L113 300L60 300"/);
    expect(m).toMatch(/<circle class="le" r="3.5" cx="60" cy="300"/);
    expect(m).not.toContain('<clipPath');
    expect(m).not.toContain('class="lc"');
  });

  it('carries its draw time and delay', () => {
    const m = leader({ drawMs: 400, delayMs: 1300 });
    expect(m).toContain('--ld:400ms');
    expect(m).toContain('--b:1300ms');
  });

  it('breaks the model under it with a paper casing clipped to the model box', () => {
    const clip: Rect4 = [84, 104, 360, 360];
    const m = leader({ clip });
    expect(count(m, '<clipPath')).toBe(1);
    expect(m).toContain('<rect x="86" y="106" width="272" height="252"');
    expect(count(m, 'class="lc"')).toBe(1);
    const id = /<clipPath id="([A-Za-z0-9]+)"/.exec(m)![1]!;
    expect(m).toContain(`clip-path="url(#${id})"`);
    const casing = leaderCasing(route);
    const start = casing[0]!;
    expect(m).toContain(`class="lc" pathLength="1" d="M${Math.round(start[0] * 10) / 10} ${Math.round(start[1] * 10) / 10}L`);
    expect(m.indexOf('class="lc"')).toBeLessThan(m.indexOf('class="ld"'));
  });

  it('draws no casing for a route under 34 px', () => {
    const m = leader({ route: [[10, 10], [30, 10]], clip: [0, 0, 100, 100] });
    expect(m).not.toContain('<clipPath');
    expect(m).not.toContain('class="lc"');
    expect(m).toContain('class="ld"');
  });
});

describe('sight.css', () => {
  const css = readFileSync(new URL('./sight.css', import.meta.url), 'utf8');
  const block = (selector: string): string => {
    const i = css.indexOf(`${selector} {`);
    expect(i, selector).toBeGreaterThanOrEqual(0);
    return css.slice(i, css.indexOf('}', i));
  };

  it('holds no colour value, no endless motion, no transition on everything', () => {
    expect(css).not.toContain('#');
    expect(css).not.toContain('infinite');
    expect(css).not.toContain('transition: all');
    expect(css).not.toMatch(/rgb|hsl/);
  });

  it('animates only what the sheet allows, under its own names', () => {
    const names = [...css.matchAll(/@keyframes ([\w-]+)/g)].map((m) => m[1]!);
    expect(names.length).toBeGreaterThan(0);
    for (const n of names) expect(n.startsWith('sg-'), n).toBe(true);
    for (const m of css.matchAll(/@keyframes [\w-]+ (\{(?:[^{}]|\{[^{}]*\})*\})/g)) {
      expect(m[1]).not.toMatch(/\b(width|height|top|left|opacity)\s*:/);
    }
  });

  it('draws the reticle in red pen over a paper keyline', () => {
    expect(block('.sg .sight .cs')).toContain('stroke-width: 8.5px');
    expect(block('.sg .sight .in')).toContain('var(--pen)');
    expect(block('.sg-leader .lc')).toContain('5.5px');
  });

  it('times the cue: travel from 450, the plot 450 long, the ring at 950, a press 160', () => {
    expect(css).toMatch(/\.sg\.is-cue\.sg-go \.sight \{ animation: sg-travel 400ms var\(--ease\) 450ms both/);
    expect(css).toMatch(/\.mv-view\.is-cue\.sg-go \.mv-canvas \{ animation: sg-plot 450ms/);
    expect(css).toMatch(/\.sg\.is-cue\.sg-go \.sight \.rg \{ animation: sg-press 440ms linear 950ms/);
    expect(css).toMatch(/\.sg\.is-press \.sight \.rg \{ animation: sg-pick-press 160ms/);
  });

  it('names the three states of the ring', () => {
    expect(css).toContain('.sg.is-cue .sight .rg');
    expect(css).toContain('.sg.is-rest .sight .rg');
    expect(css).toContain('.sg.is-press .sight .rg');
  });

  it('never hides the grid', () => {
    for (const m of css.matchAll(/([^{}]*\.(?:chain|bub)\b[^{}]*)\{([^{}]*)\}/g)) {
      expect(m[2]).not.toMatch(/display:\s*none|visibility:\s*hidden|opacity/);
    }
    expect(css).not.toMatch(/\.sg[^{]*:not\(\.sg-go\)[^{]*\.(chain|bub)/);
  });
});

describe('the still page', () => {
  it('writes sight.html when DRAW_SHOT_DIR is set', () => {
    const route: [number, number][] = [
      [150, 108],
      [163, 121],
      [163, 236],
      [40, 236],
    ];
    const grid = NAMES.slice(0, 4).map((n, i) => ({ n, x: 40 + i * 64, y: 18 }));
    const styled = layer({ names: grid.map((g) => g.n), rest: true, tag: { mark: 'B3', level: '+6.450', rows: false, at: [22, -38] } })
      .replace(/<g class="sg-bub">/g, () => `<g class="sg-bub" transform="translate(${grid.shift()!.x} 18)">`)
      .replace('<g class="sight">', '<g class="sight" style="--x:150px;--y:108px">')
      .replace('<svg class="sg"', '<svg class="sg" width="276" height="256" viewBox="0 0 276 256"');
    const model = '<rect x="0" y="0" width="276" height="256" fill="none" stroke="var(--ink)" stroke-width="1.5"/>';
    const markup =
      `<div style="position:relative;width:276px;height:256px;margin:12px;background:var(--paper)">` +
      `<svg width="276" height="256" aria-hidden="true">${model}<path d="M20 60H260M20 120H260M20 180H260" stroke="var(--ink)" stroke-width="1.5"/></svg>` +
      `${styled}${renderToStaticMarkup(createElement(SightLeader, { route, clip: [0, 0, 276, 256] }))}</div>`;
    shotPage('sight', markup, ['web/src/ui/draw/sight.css'], { width: 300 });
    expect(markup).toContain('sg-leader');
  });
});
