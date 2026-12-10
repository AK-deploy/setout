/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT, TOKENS_CSS, cssFiles } from './design-md';

/**
 * The floor of 1.2 holds for every rule written for Hindi, on a phone and in the laptop sheet: Devanagari carries marks
 * above and below the line, so no line may be set tighter. The running text of Hindi is 1.56 and a heading 1.26 (SPEC
 * section 2); a Hindi cell is 22 px Khand 600 at 1.3. The browser tests hold the same floor on what is drawn (`tightHindi`
 * in e2e/probes.ts); this test holds it on what is written, and runs with `npm test`.
 */

/** A rule is written for Hindi when its selector names the language in either spelling. */
const FOR_HINDI = /:lang\(hi\)|\[lang='hi'\]|\[lang="hi"\]/;

/** The line height a block of declarations sets as a plain number: a `line-height:` declaration, else the part after the slash of a `font:` shorthand. */
function lineHeightOf(body: string): string | undefined {
  const plain = /(?:^|;)\s*line-height:\s*(\d*\.?\d+)\s*(?:;|$)/.exec(body);
  if (plain?.[1] !== undefined) return plain[1];
  const shorthand = /(?:^|;)\s*font:[^;]*?\/\s*(\d*\.?\d+)(?=\s|;|$)/.exec(body);
  return shorthand?.[1];
}

/** Every rule of every sheet whose selector is written for Hindi and that sets a line height as a plain number. */
function hindiLineHeights(): { where: string; value: number }[] {
  const out: { where: string; value: number }[] = [];
  for (const file of cssFiles()) {
    const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const rule of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const selector = (rule[1] ?? '').replace(/\s+/g, ' ').trim();
      if (!FOR_HINDI.test(selector)) continue;
      const value = lineHeightOf(rule[2] ?? '');
      if (value === undefined) continue;
      out.push({ where: `${relative(ROOT, file).split('\\').join('/')}: ${selector} { line-height: ${value} }`, value: Number(value) });
    }
  }
  return out;
}

/** The declarations of the first block whose selector is exactly `selector`, with comments cut. */
function blockOf(css: string, selector: string): string {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const rule of text.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if ((rule[1] ?? '').replace(/\s+/g, ' ').trim() === selector) return rule[2] ?? '';
  }
  throw new Error(`no block ${selector} in tokens.css`);
}

describe('line height in Hindi', () => {
  const found = hindiLineHeights();

  it('finds the rules written for Hindi', () => {
    // with none found the floor below would prove nothing; only the shared sheet is pinned, not the old sheet or an area's
    const where = found.map((f) => f.where);
    expect(where).toContain("web/src/styles/system.css: html[lang='hi'] .key { line-height: 1.25 }");
    expect(where).toContain("web/src/styles/system.css: html[lang='hi'] .t-title { line-height: 1.3 }");
    expect(where).toContain("web/src/styles/system.css: html[lang='hi'] .cells > * { line-height: 1.3 }");
    expect(where).toContain("web/src/styles/system.css: html[lang='hi'] .stamp { line-height: 1.3 }");
  });

  it('is never under 1.2 in a rule written for Hindi', () => {
    expect(found.filter((f) => f.value < 1.2).map((f) => f.where)).toEqual([]);
  });

  it('reads a font shorthand too', () => {
    expect(lineHeightOf('font: 700 var(--s-title)/1.05 var(--f-head)')).toBe('1.05');
    expect(lineHeightOf('font: 600 22px var(--f-head)')).toBeUndefined();
    expect(lineHeightOf('color: red; line-height: 1.3')).toBe('1.3');
  });

  it('the two running line heights of Hindi are the tokens', () => {
    const tokens = readFileSync(TOKENS_CSS, 'utf8');
    const hindi = blockOf(tokens, "html[lang='hi']");
    expect(hindi).toMatch(/--lh-text:\s*1\.56\s*;/);
    expect(hindi).toMatch(/--lh-head:\s*1\.26\s*;/);
    const root = blockOf(tokens, ':root');
    expect(root).toMatch(/--lh-text:\s*1\.38\s*;/);
    expect(root).toMatch(/--lh-head:\s*1\.04\s*;/);
  });
});
