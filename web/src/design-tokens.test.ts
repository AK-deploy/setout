/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BRAND } from '../../shared/brand';
import { TOKENS_CSS, contrast, readDesign, readTokens, rootTokens } from './design-md';

/**
 * docs/DESIGN.md holds the design in its YAML front matter. This test keeps that document and web/src/styles/tokens.css from
 * drifting apart, and keeps every pair of colours that carries text or a line readable.
 */
const design = readDesign();
const root = readTokens();
const HEX = /^#[0-9a-f]{6}$/i;

/** The document's colour names and the token each one is written as in tokens.css. */
const TOKEN_OF: Record<string, string> = {
  paper: 'paper',
  ink: 'ink',
  'red-pen': 'pen',
  'drawing-magenta': 'magenta',
  board: 'board',
};
const FIVE = Object.keys(TOKEN_OF);
const OLD_NAMES_AT = '---------- old names';

/** tokens.css without its comments, split at the line that starts the old names. */
function tokensSplit(): [string, string] {
  const text = readFileSync(TOKENS_CSS, 'utf8');
  const at = text.indexOf(OLD_NAMES_AT);
  if (at < 0) throw new Error('no old-names line in tokens.css');
  const lineEnd = text.indexOf('\n', at);
  return [text.slice(0, text.lastIndexOf('\n', at)), text.slice(lineEnd)];
}
/** The declarations of the first `:root` block, above the old names. */
const newNames = (): Record<string, string> => rootTokens(tokensSplit()[0]);
/** The declarations of the second `:root` block, the aliases. */
const oldNames = (): Record<string, string> => rootTokens(tokensSplit()[1]);

/** The declarations of the first block whose selector is exactly `selector`, comments removed, by name without the dashes. */
function block(selector: string): Record<string, string> {
  const css = readFileSync(TOKENS_CSS, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const at = css.indexOf(`${selector} {`);
  if (at < 0) throw new Error(`no block "${selector}" in tokens.css`);
  const start = css.indexOf('{', at) + 1;
  const end = css.indexOf('}', start);
  const out: Record<string, string> = {};
  for (const decl of css.slice(start, end).split(';')) {
    const colon = decl.indexOf(':');
    if (colon < 0) continue;
    const name = decl.slice(0, colon).trim();
    if (name.startsWith('--')) out[name.slice(2)] = decl.slice(colon + 1).trim();
  }
  return out;
}

describe('the document', () => {
  it('names the product by its constant', () => {
    expect(design.name).toBe(BRAND.name);
  });

  it('has five colours and one alias', () => {
    const { primary, ...five } = design.colors;
    expect(Object.keys(five).sort()).toEqual([...FIVE].sort());
    for (const [name, value] of Object.entries(five)) expect(value, `colors.${name}`).toMatch(HEX);
    const values = Object.values(five).map((v) => v.toLowerCase());
    expect(new Set(values).size).toBe(values.length);
    expect(primary).toBe('{colors.ink}');
  });

  it('has every component referring to a colour, a type role and a radius that exist', () => {
    const groups: Record<string, Record<string, unknown>> = { colors: design.colors, typography: design.typography, rounded: design.rounded };
    const seen: string[] = [];
    for (const [component, props] of Object.entries(design.components)) {
      for (const [prop, value] of Object.entries(props)) {
        const ref = /^\{(\w+)\.([\w-]+)\}$/.exec(String(value));
        if (!ref) continue;
        seen.push(`${component}.${prop}`);
        expect(groups[ref[1]!], `${component}.${prop}: ${value}`).toBeDefined();
        expect(groups[ref[1]!]![ref[2]!], `${component}.${prop}: ${value} does not exist`).toBeDefined();
      }
    }
    expect(seen.length).toBeGreaterThan(30);
  });
});

describe('tokens.css', () => {
  it('has the same five colours and no other', () => {
    for (const [name, token] of Object.entries(TOKEN_OF)) {
      expect(root[token], `--${token} is missing from :root`).toBeDefined();
      expect(root[token]!.toLowerCase(), `--${token} differs from colors.${name}`).toBe(design.colors[name]!.toLowerCase());
    }
    const others = Object.entries(root).filter(([token, value]) => HEX.test(value) && !Object.values(TOKEN_OF).includes(token));
    expect(others, 'a hex colour that the document does not name').toEqual([]);
    expect(root.ink2, '--ink2 is an alias of ink, not a sixth colour').toBe('var(--ink)');
  });

  it('has three line weights', () => {
    const n = newNames();
    expect(n.w1).toBe('1.5px');
    expect(n.w2).toBe('2.5px');
    expect(n.w3).toBe('4px');
    expect(n.w1).toBe(design.lines.thin);
    expect(n.w2).toBe(design.lines.medium);
    expect(n.w3).toBe(design.lines.heavy);
    expect(Object.keys(n).filter((k) => /^w\d+$/.test(k)).sort()).toEqual(['w1', 'w2', 'w3']);
  });

  it('has one module', () => {
    const n = newNames();
    const sp = design.spacing;
    const want: Record<string, [string, string]> = {
      u: ['4px', 'module'],
      gut: ['16px', 'gutter'],
      tap: ['48px', 'tap'],
      row: ['56px', 'row'],
      key: ['64px', 'key'],
      strip: ['420px', 'strip'],
    };
    for (const [token, [value, name]] of Object.entries(want)) {
      expect(n[token], `--${token}`).toBe(value);
      expect(sp[name], `spacing.${name}`).toBe(value);
    }
  });

  it('has the size scale, in rem', () => {
    const n = newNames();
    const names = Object.keys(n).filter((k) => k.startsWith('s-')).sort();
    expect(names).toEqual(['s-answer', 's-fig', 's-label', 's-mark', 's-min', 's-sub', 's-title']);
    const values: Record<string, string> = {
      's-min': '1rem',
      's-label': '1.0625rem',
      's-title': '1.375rem',
      's-answer': '2.375rem',
      's-sub': '1.75rem',
      's-mark': '112px',
      's-fig': '1.0625rem',
    };
    for (const [token, value] of Object.entries(values)) expect(n[token], `--${token}`).toBe(value);
    const px = (v: string) => (v.endsWith('rem') ? parseFloat(v) * 16 : parseFloat(v));
    const role: Record<string, string> = { 's-min': 'min', 's-label': 'label', 's-title': 'title', 's-answer': 'answer', 's-sub': 'sub', 's-mark': 'mark', 's-fig': 'figure' };
    const want: Record<string, number> = { 's-min': 16, 's-label': 17, 's-title': 22, 's-answer': 38, 's-sub': 28, 's-mark': 112, 's-fig': 17 };
    for (const [token, r] of Object.entries(role)) {
      expect(px(n[token]!), `--${token} in px`).toBe(want[token]);
      expect(design.typography[r]?.fontSize, `typography.${r}`).toBe(`${want[token]}px`);
    }
    for (const token of names.filter((k) => k !== 's-mark')) expect(n[token], `--${token} is written in rem`).toMatch(/rem$/);
  });

  it('has three voices', () => {
    const n = newNames();
    expect(n['f-head']).toMatch(/^'Khand'/);
    expect(n['f-text']).toMatch(/^'Hind'/);
    expect(n['f-letter']).toMatch(/^'National Park', 'Hind'/);
    const family = (role: string) => design.typography[role]?.fontFamily;
    expect(family('answer')).toBe('Khand');
    expect(family('title')).toBe('Khand');
    expect(family('label')).toBe('Hind');
    expect(family('min')).toBe('Hind');
    for (const role of ['figure', 'plate', 'mark']) expect(family(role), role).toBe('National Park');
  });

  it('has the line heights, and the Hindi ones', () => {
    const n = newNames();
    expect(n['lh-text']).toBe('1.38');
    expect(n['lh-head']).toBe('1.04');
    const hi = block("html[lang='hi']");
    expect(hi['lh-text']).toBe('1.56');
    expect(hi['lh-head']).toBe('1.26');
    expect(design.typography['label-hi']?.lineHeight).toBe(1.56);
    expect(design.typography['answer-hi']?.lineHeight).toBe(1.26);
  });

  it('has the motion times', () => {
    const n = newNames();
    expect(n['t-press']).toBe('120ms');
    expect(n['t-mark']).toBe('240ms');
    expect(n['t-ui']).toBe('320ms');
    for (const token of ['t-press', 't-mark', 't-ui']) expect(parseFloat(n[token]!), `--${token}`).toBeLessThanOrEqual(400);
  });

  // Deleted again by the task that removes the old token names (F-26).
  it('keeps the old names as aliases until the screens have moved', () => {
    const o = oldNames();
    expect(o.ink2).toBe('var(--ink)');
    expect(o.face).toBe('var(--f-text)');
    expect(o.radius).toBe('0px');
    for (const name of ['fs-answer', 'fs-name', 'fs-body', 'fs-q', 'fs-btn', 'lh-head-old', 'lh-label', 'lh-run', 'side', 's1', 's2', 's3', 's4', 's5', 'touch', 'btn-h', 'radius', 'pic-h']) {
      expect(o[name], `--${name} is missing from the old names`).toBeDefined();
    }
    for (const [name, value] of Object.entries(o)) expect(HEX.test(value), `--${name}`).toBe(false);
    expect(o['lh-head']).toBeUndefined();
  });
});

describe('contrast', () => {
  const c = design.colors;
  /** Every pair that carries text or a line, with what it is for. */
  const pairs = [
    { fg: 'ink', bg: 'paper', min: 15, why: 'text and drawing lines on paper' },
    { fg: 'paper', bg: 'ink', min: 15, why: 'text on a filled key' },
    { fg: 'paper', bg: 'red-pen', min: 7, why: 'the number on a plate' },
    { fg: 'red-pen', bg: 'paper', min: 7, why: 'the gap in a chain, a dropped character' },
    { fg: 'red-pen', bg: 'board', min: 6, why: 'a stamp on the board' },
    { fg: 'ink', bg: 'board', min: 14, why: 'text on the board' },
    { fg: 'drawing-magenta', bg: 'paper', min: 4.5, why: 'a line on paper, never text' },
    { fg: 'drawing-magenta', bg: 'ink', min: 3, why: 'a line inside its casing, never text' },
  ];

  it.each(pairs)('$fg on $bg is at least $min ($why)', ({ fg, bg, min }) => {
    const ratio = contrast(c[fg]!, c[bg]!);
    expect(ratio, `${fg} ${c[fg]} on ${bg} ${c[bg]} is ${ratio.toFixed(2)}, needs ${min}`).toBeGreaterThanOrEqual(min);
  });
});

describe('the document and the old look', () => {
  it('has left the old look and the old name behind', () => {
    const text = readFileSync(new URL('../../docs/DESIGN.md', import.meta.url), 'utf8');
    for (const word of ['Field Ledger', 'Sun mode', 'data-contrast', 'styles.css', 'Pramaan']) expect(text, word).not.toContain(word);
  });
});
