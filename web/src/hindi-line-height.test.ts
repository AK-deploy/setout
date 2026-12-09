/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT, cssFiles } from './design-md';

/**
 * The design's tightest line height is 1.2, for a heading (FINAL-DIRECTION section 3: "1.2 headings, 1.4 one-line labels,
 * 1.5 running English, 1.6 running Hindi"). Devanagari carries marks above and below the line, so no rule written for Hindi
 * may set a line tighter than that, on a phone or in the wide frame. The browser tests hold the same floor on what is drawn
 * (`tightHindi` in e2e/probes.ts); this test holds it on what is written, and runs with `npm test`.
 */

/** Every rule of every sheet whose selector is written for Hindi and that sets a line height as a plain number. */
function hindiLineHeights(): { where: string; value: number }[] {
  const out: { where: string; value: number }[] = [];
  for (const file of cssFiles()) {
    const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const rule of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const selector = (rule[1] ?? '').trim();
      if (!selector.includes(':lang(hi)')) continue;
      const set = /(?:^|;)\s*line-height:\s*(\d*\.?\d+)\s*(?:;|$)/.exec(rule[2] ?? '');
      if (set?.[1] === undefined) continue;
      out.push({ where: `${relative(ROOT, file).split('\\').join('/')}: ${selector} { line-height: ${set[1]} }`, value: Number(set[1]) });
    }
  }
  return out;
}

describe('line height in Hindi', () => {
  const found = hindiLineHeights();

  it('finds the rules written for Hindi', () => {
    // the answer line on a phone and in the wide frame are two of them; with none found the test below would prove nothing
    expect(found.map((f) => f.where)).toContain('web/src/styles/system.css: :lang(hi) .answer, :lang(hi) .outcome { line-height: 1.3 }');
    expect(found.map((f) => f.where)).toContain('web/src/ui/result/wide.css: .wide.wx:lang(hi) .answer { line-height: 1.2 }');
  });

  it('is never under 1.2 in a rule written for Hindi', () => {
    expect(found.filter((f) => f.value < 1.2).map((f) => f.where)).toEqual([]);
  });
});
