/// <reference types="node" />
import { describe, expect, it } from 'vitest';
import { copyStrings, type CopyString } from './copy-strings';
import { readDesign } from './design-md';

/**
 * The copy rules of docs/DESIGN.md 4.18 as a lint over every string passed to t(en, hi).
 *
 * Rules marked `hard` in the DESIGN.md front matter fail the test for any string that is not in BASELINE.
 * Rules marked `soft` only produce a warning. BASELINE records the copy that existed before the redesign and
 * broke a rule; it is never grown for new copy: write the string so it passes, or change the rule in DESIGN.md.
 */

const design = readDesign() as unknown as {
  copy: { hard: string[]; soft: string[]; 'colour-words': { en: string[]; hi: string[] } };
};
const { hard, soft } = design.copy;
const colourWords = design.copy['colour-words'];

const DEVANAGARI = /[ऀ-ॿ]/;
const asWord = (words: string[]) => new RegExp(`\\b(${words.join('|')})\\b`, 'i');
// \b does not work next to Devanagari, so Hindi words are fenced by "not a Devanagari letter".
const asHindiWord = (words: string[]) => new RegExp(`(^|[^\\u0900-\\u097F])(${words.join('|')})(?![\\u0900-\\u097F])`);

type Rule = (c: CopyString) => boolean;

const RULES: Record<string, Rule> = {
  'colour-word': (c) => asWord(colourWords.en).test(c.en) || asHindiWord(colourWords.hi).test(c.hi),
  'middle-dot': (c) => /·/.test(c.en) || /·/.test(c.hi),
  'dash-label': (c) => /\s[—–]\s/.test(c.en) || /\s[—–]\s/.test(c.hi) || /^[A-Z][A-Z ]{2,}\s*[—–-]\s/.test(c.en),
  'no-hindi': (c) => /[A-Za-z]{4,}/.test(c.en) && !DEVANAGARI.test(c.hi),
  'trailing-arrow': (c) => /[→›»]\s*$/.test(c.en) || /[→›»]\s*$/.test(c.hi),
  'caps-label': (c) => /^[A-Z][A-Z0-9 ]{3,}$/.test(c.en),
};

/**
 * Existing copy that breaks a rule, keyed `rule|English text`. The three middle-dot strings include the honesty label
 * `Simulated site · not a photo`, whose exact wording section 2 forbids changing.
 */
const BASELINE = new Set<string>([
  'middle-dot|Simulated site · not a photo',
  'middle-dot|Daily report · {}',
  'middle-dot|Holding on motion sensors · {} s',
  'caps-label|THIS WAY UP',
]);

const strings = copyStrings();
const keyOf = (rule: string, c: CopyString) => `${rule}|${c.en}`;

describe('copy lint', () => {
  it('finds the strings it checks', () => {
    expect(strings.length).toBeGreaterThan(200);
    expect(strings.every((c) => c.en.length > 0)).toBe(true);
  });

  it('names only rules it implements', () => {
    for (const rule of [...hard, ...soft]) expect(RULES[rule], `rule "${rule}" in DESIGN.md has no check`).toBeDefined();
    for (const rule of Object.keys(RULES)) expect([...hard, ...soft], `rule "${rule}" is not marked hard or soft`).toContain(rule);
  });

  it.each(hard)('hard rule %s: no new string breaks it', (rule) => {
    const bad = strings
      .filter((c) => RULES[rule]!(c) && !BASELINE.has(keyOf(rule, c)))
      .map((c) => `${c.file}:${c.line}  "${c.en}" / "${c.hi}"`);
    expect(bad, `new copy breaks "${rule}" (docs/DESIGN.md 4.18)`).toEqual([]);
  });

  it('lists the warnings: baseline copy and soft rules', () => {
    const warnings: string[] = [];
    for (const rule of [...hard, ...soft]) {
      for (const c of strings) {
        if (!RULES[rule]!(c)) continue;
        const known = BASELINE.has(keyOf(rule, c));
        if (known || soft.includes(rule)) warnings.push(`${rule}${known ? ' (baseline)' : ''}: ${c.file}:${c.line} "${c.en}"`);
      }
    }
    const stale = [...BASELINE].filter((key) => !strings.some((c) => Object.keys(RULES).some((rule) => keyOf(rule, c) === key && RULES[rule]!(c))));
    if (warnings.length) console.warn(`copy lint warnings (${warnings.length}):\n  ${warnings.join('\n  ')}`);
    if (stale.length) console.warn(`copy lint baseline entries no longer in the code (delete them):\n  ${stale.join('\n  ')}`);
    // Warnings never fail the build; this only proves the report ran.
    expect(Array.isArray(warnings)).toBe(true);
  });

  it('catches what it is meant to catch', () => {
    const sample = (en: string, hi: string): CopyString => ({ file: 'x.tsx', line: 1, en, hi });
    expect(RULES['colour-word']!(sample('Mark the red ones', 'x'))).toBe(true);
    expect(RULES['colour-word']!(sample('Shared', 'हरा निशान'))).toBe(true);
    expect(RULES['colour-word']!(sample('Credit', 'सीमा'))).toBe(false);
    expect(RULES['middle-dot']!(sample('Column · P1', 'x'))).toBe(true);
    expect(RULES['dash-label']!(sample('Result — all clear', 'x'))).toBe(true);
    expect(RULES['no-hindi']!(sample('Save the project', 'Save the project'))).toBe(true);
    expect(RULES['no-hindi']!(sample('Save the project', 'प्रोजेक्ट सहेजें'))).toBe(false);
  });
});
