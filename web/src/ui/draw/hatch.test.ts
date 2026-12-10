import { existsSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { HatchPattern, hatchFill, type HatchKind } from './Hatch';
import { keepScale } from './keep';
import { shotPage } from './testing/shot';

const kinds: HatchKind[] = ['brick', 'conc', 'earth', 'pen', 'set'];
const draw = (kind: HatchKind): string =>
  renderToStaticMarkup(createElement('svg', null, createElement('defs', null, createElement(HatchPattern, { kind, id: 'h1' }))));

describe('hatch patterns', () => {
  it('each kind is one user-space pattern of its size', () => {
    for (const k of kinds) {
      const m = draw(k);
      expect(m.match(/<pattern id="h1"/g)?.length).toBe(1);
      expect(m).toContain('patternUnits="userSpaceOnUse"');
    }
    expect(draw('brick')).toMatch(/width="6" height="6"/);
    expect(draw('brick')).toContain('patternTransform="rotate(45)"');
    const conc = draw('conc');
    expect(conc).toMatch(/width="20" height="20"/);
    expect(conc.match(/<circle/g)?.length).toBe(4);
    expect(conc).not.toContain('patternTransform');
    expect(draw('earth')).toMatch(/width="10" height="10"/);
    expect(draw('pen')).toMatch(/width="6" height="6"/);
    expect(draw('pen')).toContain('hx-pen');
    expect(draw('set')).toMatch(/width="7" height="7"/);
  });

  it('writes no colour', () => {
    for (const k of kinds) {
      const m = draw(k);
      expect(m).not.toMatch(/#[0-9a-fA-F]/);
      expect(m).not.toContain('rgb');
    }
  });

  it('hatchFill names the pattern', () => {
    expect(hatchFill('h1')).toBe('url(#h1)');
  });
});

describe('keepScale', () => {
  it('is drawing units per screen pixel', () => {
    const vb = { width: 1130, height: 900 };
    const box = { width: 360, height: 286.7 };
    const sx = 1130 / 360;
    const sy = 900 / 286.7;
    expect(keepScale(vb, box)).toBe(Math.max(sx, sy));
    expect(keepScale(vb, box)).toBeCloseTo(sx, 3);
    expect(keepScale(vb, box, true)).toBe(Math.min(sx, sy));
    expect(keepScale(vb, { width: 0, height: 286.7 })).toBe(1);
  });
});

describe('the style files', () => {
  it('hold no colour and the rules of the design', () => {
    const hatch = readFileSync(new URL('./hatch.css', import.meta.url), 'utf8');
    const keep = readFileSync(new URL('./keep.css', import.meta.url), 'utf8');
    expect(hatch).not.toContain('#');
    expect(keep).not.toContain('#');
    expect(hatch).toContain('.hx-paper { fill: var(--paper); }');
    expect(hatch).toContain('.hx-ink { fill: none; stroke: var(--ink); stroke-width: var(--w1); }');
    expect(hatch).toContain('.hx-dot { fill: var(--ink); }');
    expect(hatch).toContain('.hx-pen { fill: none; stroke: var(--pen); stroke-width: 2px; }');
    expect(keep).toContain('.fix { transform: scale(var(--k, 1)); }');
  });
});

describe('shotPage', () => {
  it('writes nothing when DRAW_SHOT_DIR is not set', () => {
    const before = process.env.DRAW_SHOT_DIR;
    delete process.env.DRAW_SHOT_DIR;
    try {
      expect(() => shotPage('x', '<p></p>', [])).not.toThrow();
      expect(existsSync('x.html')).toBe(false);
    } finally {
      if (before !== undefined) process.env.DRAW_SHOT_DIR = before;
    }
  });

  it('writes the page when it is set', () => {
    const before = process.env.DRAW_SHOT_DIR;
    const dir = mkdtempSync(`${tmpdir()}/shot-`);
    process.env.DRAW_SHOT_DIR = dir;
    try {
      shotPage('y', '<p></p>', ['web/src/ui/draw/keep.css']);
      expect(readdirSync(dir)).toEqual(['y.html']);
      expect(readFileSync(`${dir}/y.html`, 'utf8')).toContain('.fix');
    } finally {
      if (before === undefined) delete process.env.DRAW_SHOT_DIR;
      else process.env.DRAW_SHOT_DIR = before;
    }
  });
});
