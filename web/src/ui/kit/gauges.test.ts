import { readFileSync } from 'node:fs';
import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LanguageProvider } from '../../lib/i18n';
import { Confidence } from './Confidence';
import { ScaleBar } from './ScaleBar';
import { LevelBody, Vial } from './Vial';
import { level } from './format';

function render(node: ReactElement): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: 'en', children: node }));
}

const NAME = 'Level: the unit is where it is planned';
const inOrder = (markup: string, parts: string[]): void => {
  let at = -1;
  for (const part of parts) {
    const next = markup.indexOf(part, at + 1);
    expect(next, part).toBeGreaterThan(at);
    at = next;
  }
};
const count = (markup: string, needle: string): number => markup.split(needle).length - 1;

describe('a level has a sign and three decimals', () => {
  it('writes the sign, then three decimals', () => {
    expect(level(6.45)).toBe('+6.450');
    expect(level(0.45)).toBe('+0.450');
    expect(level(-0.15)).toBe('-0.150');
    expect(level(0)).toBe('+0.000');
    expect(level(12.45)).toBe('+12.450');
  });
});

describe('the level reads centre, off or nothing, and says so', () => {
  it('centre', () => {
    const m = render(h(Vial, { state: 'centre', name: NAME }));
    expect(m).toContain('class="vial vial--centre"');
    expect(m).toContain('viewBox="0 0 96 32"');
    expect(m).toContain('role="img"');
    expect(m).toContain(`aria-label="${NAME}"`);
    inOrder(m, [
      '<rect class="vbody" x="1.5" y="1.5" width="93" height="29"',
      '<rect class="t vwin" x="16" y="8" width="64" height="16" rx="8"',
      '<path class="t" d="M38 8v16M58 8v16"',
      '<ellipse class="s vb" style="--bx:-23px" cx="48" cy="16" rx="8" ry="4.5"',
    ]);
    expect(count(m, '<ellipse')).toBe(1);
    expect(m).not.toContain('varr');
  });

  it('off', () => {
    const m = render(h(Vial, { state: 'off', name: 'Level: the unit is not where it is planned' }));
    expect(m).toContain('viewBox="0 0 96 44"');
    expect(m).toContain('cx="71"');
    expect(m).toContain('<g class="varr"><path class="r" d="M64 38h20"></path><path class="rs" d="M57 38l9-4.500v9z"></path></g>');
    expect(count(m, '<ellipse')).toBe(1);
  });

  it('none', () => {
    const m = render(h(Vial, { state: 'none', name: 'Level: no reading' }));
    expect(m).toContain('viewBox="0 0 96 32"');
    expect(count(m, 'stroke-dasharray="7 5"')).toBe(1);
    expect(tagOf(m, 'class="vbody"')).toContain('stroke-dasharray="7 5"');
    expect(m).toContain('<path class="r vx" d="M42 10l12 12M54 10L42 22"');
    expect(m).not.toContain('<ellipse');
  });

  it('writes no colour and only the bubble style', () => {
    for (const state of ['centre', 'off', 'none'] as const) {
      const m = render(h(Vial, { state, name: 'x' }));
      expect(m).not.toContain('fill=');
      expect(m).not.toContain('stroke="');
      expect(count(m, 'style=')).toBe(state === 'none' ? 0 : 1);
      if (state !== 'none') expect(m).toContain('style="--bx:-23px"');
    }
  });
});

function tagOf(markup: string, needle: string): string {
  const at = markup.indexOf(needle);
  return markup.slice(markup.lastIndexOf('<', at), markup.indexOf('>', at) + 1);
}

describe('a spirit level, not a capsule', () => {
  it('has no tube and no knob', () => {
    for (const state of ['centre', 'off', 'none'] as const) {
      const m = render(h(Vial, { state, name: 'x' }));
      expect(m).not.toContain('rx="11"');
      expect(m).not.toContain('M37 5v22');
      expect(m).not.toContain('class="p"');
      expect(count(m, 'class="vbody"')).toBe(1);
      expect(count(m, 'vwin')).toBe(1);
    }
  });
});

describe("in an answer's box, and the body alone", () => {
  it('boxed gives the 96 by 48 box in every state', () => {
    for (const state of ['centre', 'off', 'none'] as const) {
      expect(render(h(Vial, { state, name: 'x', boxed: true }))).toContain('viewBox="0 -8 96 48"');
    }
  });

  it('LevelBody is the three shapes of the body', () => {
    const m = renderToStaticMarkup(h('svg', null, h(LevelBody, {})));
    expect(count(m, '<rect')).toBe(2);
    expect(count(m, '<path')).toBe(1);
    expect(m).not.toContain('stroke-dasharray');
    const broken = renderToStaticMarkup(h('svg', null, h(LevelBody, { broken: true })));
    expect(count(broken, 'stroke-dasharray')).toBe(1);
    expect(tagOf(broken, 'stroke-dasharray')).toContain('class="vbody"');
  });
});

describe('the confidence string has three bays and no digit', () => {
  it('two bays', () => {
    const m = render(h(Confidence, { steps: 2, name: 'Confidence: two of three' }));
    expect(m).toContain('<svg class="conf" viewBox="0 0 114 24" role="img"');
    expect(m).toContain('<path class="t" d="M2 12h110"></path>');
    expect(count(m, 'class="h"')).toBe(2);
    expect(m).toContain('<path class="h" d="M6 12H40">');
    expect(m).toContain('<path class="h" d="M40 12H74">');
    for (const t of ['M2 17l8 -10', 'M36 17l8 -10', 'M70 17l8 -10', 'M104 17l8 -10']) expect(m).toContain(`d="${t}"`);
    expect(m.replace(/<[^>]*>/g, '')).toBe('');
  });

  it('three bays that agree', () => {
    const m = render(h(Confidence, { steps: 3, agree: true, name: 'x' }));
    expect(m).toContain('d="M2 12h110M2 17h110"');
    expect(count(m, 'class="h"')).toBe(3);
    expect(m).toContain('d="M2 21l8 -14"');
    expect(m.replace(/<[^>]*>/g, '')).toBe('');
  });
});

describe('the scale bar is a drawn bar, with its ratio lettered beside it', () => {
  it('the bar alone', () => {
    const m = render(h(ScaleBar, {}));
    expect(m).toContain('<svg class="scalebar" viewBox="0 0 96 12" width="96" height="12" aria-hidden="true"');
    expect(m).toContain('<rect class="o" x="0.75" y="2.75" width="94.5" height="6.5"');
    expect(m).toContain('<path class="f" d="M0 2h24v8H0zM48 2h24v8H48z"');
    expect(m).not.toContain('mk-scale');
  });

  it('the bar with its ratio', () => {
    const m = render(h(ScaleBar, { width: 88, ratio: '1:50', name: 'Scale 1 to 50' }));
    expect(m).toContain('<span class="mk-scale" role="img" aria-label="Scale 1 to 50">');
    expect(m).toContain('viewBox="0 0 88 12"');
    expect(m).toContain('d="M0 2h22v8H0zM44 2h22v8H44z"');
    expect(m).toContain('<span class="fig">1:50</span>');
    expect(m.indexOf('<svg')).toBeLessThan(m.indexOf('<span class="fig">'));
  });
});

describe('none of the three writes a colour', () => {
  it('has no hex colour, fill or stroke in its source', () => {
    for (const file of ['Vial.tsx', 'Confidence.tsx', 'ScaleBar.tsx']) {
      const source = readFileSync(new URL(`./${file}`, import.meta.url), 'utf8');
      expect(source, file).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(source, file).not.toMatch(/fill=|stroke="/);
    }
  });
});
