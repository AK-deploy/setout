/// <reference types="node" />
import { describe, expect, it } from 'vitest';
import { contrast, readCss, readDesign, rootTokens } from './design-md';

/**
 * docs/DESIGN.md holds the tokens in its YAML front matter. This test is what keeps the document and
 * web/src/styles.css from drifting apart, and what keeps every allowed colour pair readable.
 */
const design = readDesign();
const root = rootTokens(readCss());
const HEX = /^#[0-9a-f]{6}$/i;

describe('DESIGN.md front matter', () => {
  it('has the sections the tests read', () => {
    expect(design.name).toBe('Pramaan Field Ledger');
    expect(Object.keys(design.colors).length).toBeGreaterThan(15);
    expect(design.pairs.length).toBeGreaterThan(8);
    for (const [name, value] of Object.entries(design.colors)) expect(value, `colors.${name}`).toMatch(HEX);
  });

  it('only pairs known colours', () => {
    for (const pair of design.pairs) {
      expect(design.colors[pair.fg], `pair fg "${pair.fg}"`).toBeDefined();
      expect(pair.bg.length, `pair ${pair.fg} has backgrounds`).toBeGreaterThan(0);
      for (const bg of pair.bg) expect(design.colors[bg], `pair ${pair.fg} on "${bg}"`).toBeDefined();
      expect(pair.min, `pair ${pair.fg} has a minimum`).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('contrast of every allowed pair', () => {
  const rows = design.pairs.flatMap((pair) => pair.bg.map((bg) => ({ fg: pair.fg, bg, min: pair.min, kind: pair.kind ?? 'text' })));
  it.each(rows)('$fg on $bg is at least $min ($kind)', ({ fg, bg, min }) => {
    const ratio = contrast(design.colors[fg]!, design.colors[bg]!);
    expect(ratio, `${fg} ${design.colors[fg]} on ${bg} ${design.colors[bg]} is ${ratio.toFixed(2)}, needs ${min}`).toBeGreaterThanOrEqual(min);
  });

  it('keeps accent out of text: it is only ever a ring, fill or underline', () => {
    const accentAsText = design.pairs.filter((p) => p.fg === 'accent' && !/never text/.test(p.kind ?? ''));
    expect(accentAsText).toEqual([]);
  });
});

describe(':root in styles.css matches the front matter', () => {
  it('has every colour of the front matter with the same value', () => {
    for (const [name, value] of Object.entries(design.colors)) {
      expect(root[name], `--${name} is missing from :root`).toBeDefined();
      expect(root[name]!.toLowerCase(), `--${name} in :root differs from DESIGN.md (${value})`).toBe(value.toLowerCase());
    }
  });

  it('has no hex colour the front matter lacks', () => {
    for (const [name, value] of Object.entries(root)) {
      if (!HEX.test(value)) continue;
      expect(design.colors[name], `--${name}: ${value} is in :root but not in DESIGN.md`).toBeDefined();
    }
  });

  it('has no old token names left as aliases of the new ones (K36 removed them)', () => {
    // A token in :root is either a value or one of these structural names that point at another token.
    // Anything else that is only `var(--other)` is an alias, and each alias is a second name for one thing.
    const aliases = Object.entries(root)
      .filter(([name, value]) => /^var\(--[a-z0-9-]+\)$/.test(value) && !['radius', 'unsure-ink', 'unsure-bg', 'focus'].includes(name))
      .map(([name]) => name);
    expect(aliases).toEqual([]);
  });

  it('has the type and target tokens', () => {
    expect(root['fs-body']).toBe(`${String(design['fs-body'])}px`);
    expect(root.target).toBe(`${design.target.min}px`);
    expect(root['target-primary']).toBe(`${design.target.primary}px`);
    const quote = (v: string) => v.replace(/["']/g, '').replace(/\s+/g, ' ');
    expect(quote(root.display ?? '')).toBe(quote(String(design.type.display)));
  });
});
