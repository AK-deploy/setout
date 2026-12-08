/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BRAND } from '../../shared/brand';
import { TOKENS_CSS, contrast, readDesign, readTokens } from './design-md';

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
  'second-ink': 'ink2',
  'red-pen': 'pen',
  'drawing-magenta': 'magenta',
};
const FIVE = Object.keys(TOKEN_OF);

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

const hindi = block(':lang(hi):not(.wide *)');
const wide = block('.wide, .wide:lang(hi)');
const size = (role: string) => design.typography[role]?.fontSize;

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
  });

  it('has the type sizes of the document', () => {
    const phone: Record<string, string> = { 'fs-answer': 'answer', 'fs-name': 'name', 'fs-body': 'body', 'fs-q': 'qualifier', 'fs-btn': 'button' };
    for (const [token, role] of Object.entries(phone)) expect(root[token], `--${token}`).toBe(size(role));
    const hi: Record<string, string> = { 'fs-answer': 'answer-hi', 'fs-body': 'body-hi', 'fs-q': 'qualifier-hi' };
    for (const [token, role] of Object.entries(hi)) expect(hindi[token], `--${token} in :lang(hi)`).toBe(size(role));
    const wideSizes: Record<string, string> = {
      'fs-answer': 'answer-wide',
      'fs-name': 'name-wide',
      'fs-body': 'body-wide',
      'fs-q': 'qualifier-wide',
      'fs-btn': 'button-wide',
    };
    for (const [token, role] of Object.entries(wideSizes)) expect(wide[token], `--${token} in .wide`).toBe(size(role));
  });

  it('has the spacing and the radius of the document', () => {
    const phone: Record<string, string> = {
      side: 'side',
      s1: 's1',
      s2: 's2',
      s3: 's3',
      s4: 's4',
      s5: 's5',
      touch: 'touch',
      'btn-h': 'button',
    };
    for (const [token, name] of Object.entries(phone)) expect(root[token], `--${token}`).toBe(design.spacing[name]);
    expect(root.radius).toBe(design.rounded.control);
    expect(wide.side, '--side in .wide').toBe(design.spacing['side-wide']);
    expect(wide['btn-h'], '--btn-h in .wide').toBe(design.spacing['button-wide']);
  });
});

describe('contrast', () => {
  const c = design.colors;
  /** Every pair that carries text or a line, with what it is for. */
  const pairs = [
    { fg: 'ink', bg: 'paper', min: 15, why: 'text and drawing lines on paper' },
    { fg: 'second-ink', bg: 'paper', min: 7, why: 'qualifying words on paper' },
    { fg: 'paper', bg: 'ink', min: 15, why: 'text on the foot band and the caption band' },
    { fg: 'paper', bg: 'red-pen', min: 7, why: 'the number on a plate' },
    { fg: 'red-pen', bg: 'paper', min: 7, why: 'the gap in a chain, a dropped character' },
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
