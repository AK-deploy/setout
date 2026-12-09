/// <reference types="node" />
import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { copyStrings, pairsOf, sourceText, vocabularyStrings, type CopyString } from './copy-strings';
import { ROOT } from './design-md';

/**
 * The copy rules as a lint over every string passed to t(en, hi), every word pair written as an array, and every pair of the
 * fixed vocabulary (shared/words.ts). The rules live here. Every rule is hard: a string that breaks one fails the test unless it
 * is in BASELINE, which records what the old screens broke when the rules were written. BASELINE is never grown: write a new
 * string so that it passes.
 */

type Rule = (c: CopyString) => boolean;

const DEVANAGARI = /[ऀ-ॿ]/;
const DEVANAGARI_DIGIT = /[०-९]/;
const MIDDLE_DOT = /[·•∙⋅]/;
const ARROW = /[←-⇿⟰-⟿⤀-⥿›»‹«➔➜]/;
/** Capital words of four letters or more that stay as they are (QR, PO, IS, SHA and RCC are shorter). */
const ACRONYMS = new Set(['JSON']);
const COLOUR_EN = /\b(red|green|orange|blue)\b/i;
const COLOUR_HI = /(^|[^ऀ-ॿ])(लाल|हरा|हरी|हरे|नारंगी|नीला|नीली|नीले)(?![ऀ-ॿ])/;
const RETIRED = [/match(es)? the drawing/i, /placeholder/i, /can[’']t/i, /sign-off/i, /±/, /\bFIG\./, /usually takes/i];
const EMOJI = /\p{Extended_Pictographic}/u;

const either = (c: CopyString, test: (text: string) => boolean) => test(c.en) || test(c.hi);
// Parts such as {n} and ${count} are filled in at run time; they are not words.
const withoutParts = (text: string) => text.replace(/\$?\{[^}]*\}/g, '');

const RULES: Record<string, Rule> = {
  'both-languages': (c) => c.en === '' || c.hi === '' || (/[A-Za-z]{4,}/.test(withoutParts(c.en)) && !DEVANAGARI.test(c.hi)),
  'latin-digits': (c) => either(c, (x) => DEVANAGARI_DIGIT.test(x)),
  'middle-dot': (c) => either(c, (x) => MIDDLE_DOT.test(x)),
  arrow: (c) => either(c, (x) => ARROW.test(x)),
  'spaced-dash': (c) => either(c, (x) => /\s[—–]\s/.test(x)),
  capitals: (c) => (withoutParts(c.en).match(/\b[A-Z]{4,}\b/g) ?? []).some((word) => !ACRONYMS.has(word)),
  'colour-word': (c) => COLOUR_EN.test(c.en) || COLOUR_HI.test(c.hi),
  'retired-word': (c) => either(c, (x) => RETIRED.some((r) => r.test(x))),
  emoji: (c) => either(c, (x) => EMOJI.test(x)),
};
const RULE_NAMES = Object.keys(RULES);

/**
 * What the old screens break today, keyed `rule|file|English text`. Never grown. Each entry is deleted by the screen's own
 * task when it moves to the new parts.
 */
const BASELINE = new Set<string>([
  'middle-dot|web/src/ui/Checks.tsx|Daily report · {}',
  'middle-dot|web/src/ui/Live.tsx|Holding on motion sensors · {} s',
  'arrow|web/src/ui/NewProject.tsx|Bay widths, grid 1 → 2 → 3 …',
  'arrow|web/src/ui/NewProject.tsx|Bay widths, grid A → B → C …',
  'retired-word|web/src/ui/Checks.tsx|can’t judge',
  'retired-word|web/src/ui/Checks.tsx|All {} match the drawing',
  'retired-word|web/src/ui/Checks.tsx|Can’t judge',
  'retired-word|web/src/ui/Checks.tsx|A person confirms each finding on site. This page is a record of the check, not an approval or a sign-off.',
  'retired-word|web/src/ui/Design.tsx|of 9 match the drawing',
  'retired-word|web/src/ui/Design.tsx|A placeholder picture with its markers.',
  'capitals|web/src/ui/Sheets.tsx|▲ THIS WAY UP ▲',
  'retired-word|web/src/ui/Provenance.tsx|FIG.',
]);

/** Old files whose source holds a middle dot or an arrow written straight into the code or the JSX. Never grown. */
const SOURCE_BASELINE: string[] = [
  'web/src/ui/Checks.tsx',
  'web/src/ui/ConfidenceMeter.tsx',
  'web/src/ui/DrawingReader.tsx',
  'web/src/ui/Live.tsx',
  'web/src/ui/NewProject.tsx',
  'web/src/ui/VirtualSite.tsx',
];

/**
 * Vocabulary pairs that break a rule on purpose, keyed `rule|name`, each with its reason. Never a whole module. The Round 1 build's
 * own words for a pass (PASS_WORDS_THEN.round1 in eval/core/builds.ts) are quoted as what an old build said: they are in no pair
 * vocabularyStrings() reads, so they need no entry here.
 */
const VOCABULARY_EXCEPTIONS = new Map<string, string>([
  ['both-languages|WORDS.appName', "the product's name is one Latin word, the same in both languages"],
]);

const screens = copyStrings();
const vocabulary = vocabularyStrings();
const keyOf = (rule: string, c: CopyString) => `${rule}|${c.file}|${c.en}`;
const show = (c: CopyString) => `${c.file}:${c.line}  "${c.en}" / "${c.hi}"`;

function tsxFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) tsxFiles(full, out);
    else if (name.endsWith('.tsx') && !name.endsWith('.test.tsx')) out.push(full);
  }
  return out;
}

describe('copy lint', () => {
  it('finds the strings it checks', () => {
    expect(screens.length).toBeGreaterThan(200);
    // 339 pairs when the floor was set: shared/words.ts, the unit, place, records, message, repair, scoreboard and record words.
    expect(vocabulary.length).toBeGreaterThan(330);
  });

  it('the vocabulary breaks no rule', () => {
    const bad: string[] = [];
    for (const c of vocabulary) {
      for (const rule of RULE_NAMES) {
        if (VOCABULARY_EXCEPTIONS.has(`${rule}|${c.key}`)) continue;
        if (RULES[rule]!(c)) bad.push(`${rule}: ${c.file} ${c.key} "${c.en}" / "${c.hi}"`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('every word table of the later areas is read', () => {
    const files = new Set(vocabulary.map((c) => c.file));
    for (const file of ['shared/unit/words.ts', 'web/src/ui/unit/repair/words.ts', 'web/src/ui/unit/recordData.ts', 'eval/core/words.ts', 'shared/place/words.ts', 'shared/records.ts', 'shared/messages.ts']) {
      expect(files.has(file), `${file} gives no pair to the lint`).toBe(true);
    }
  });

  it('walks a table for its word pairs', () => {
    const found = pairsOf({ a: ['Pad', 'पैड'], b: { en: 'Level 3', hi: 'लेवल 3' }, c: () => 0 }, 'x.ts', 'X');
    expect(found.map((c) => [c.key, c.en, c.hi])).toEqual([
      ['X.a', 'Pad', 'पैड'],
      ['X.b', 'Level 3', 'लेवल 3'],
    ]);
    expect(pairsOf({ list: [{ en: 'One', hi: 'एक' }, ['Two', 'दो']], n: 3, s: 'alone' }, 'x.ts', 'Y').map((c) => c.key)).toEqual(['Y.list.0', 'Y.list.1']);
  });

  it.each(RULE_NAMES)('no new string breaks %s', (rule) => {
    const bad = screens.filter((c) => RULES[rule]!(c) && !BASELINE.has(keyOf(rule, c))).map(show);
    expect(bad, `new copy breaks "${rule}"`).toEqual([]);
  });

  it("no dot or arrow in a screen's source", () => {
    const bad: string[] = [];
    for (const file of tsxFiles(join(ROOT, 'web/src'))) {
      const path = relative(ROOT, file);
      if (SOURCE_BASELINE.includes(path)) continue;
      const lines = sourceText(file).split('\n');
      lines.forEach((line, i) => {
        if (MIDDLE_DOT.test(line) || ARROW.test(line)) bad.push(`${path}:${i + 1}  ${line.trim()}`);
      });
    }
    expect(bad, 'a middle dot or an arrow is written into a screen').toEqual([]);
  });

  it('lists baseline entries that are gone', () => {
    const warnings: string[] = [];
    for (const rule of RULE_NAMES) {
      for (const c of screens) if (RULES[rule]!(c) && BASELINE.has(keyOf(rule, c))) warnings.push(`${rule} (baseline): ${show(c)}`);
    }
    const stale = [...BASELINE].filter((key) => !screens.some((c) => RULE_NAMES.some((rule) => keyOf(rule, c) === key && RULES[rule]!(c))));
    const staleFiles = SOURCE_BASELINE.filter((path) => !sourceText(join(ROOT, path)).match(new RegExp(`${MIDDLE_DOT.source}|${ARROW.source}`)));
    if (warnings.length) console.warn(`copy lint, old strings still in the baseline (${warnings.length}):\n  ${warnings.join('\n  ')}`);
    if (stale.length) console.warn(`copy lint baseline entries no longer in the code (delete them):\n  ${stale.join('\n  ')}`);
    if (staleFiles.length) console.warn(`copy lint source baseline files that no longer break the rule (delete them):\n  ${staleFiles.join('\n  ')}`);
    // Warnings never fail the build; this only proves the report ran.
    expect(Array.isArray(warnings)).toBe(true);
  });

  it('catches what it is meant to catch', () => {
    const sample = (en: string, hi: string): CopyString => ({ file: 'x.tsx', line: 1, en, hi });
    const breaks = (rule: string, en: string, hi: string) => RULES[rule]!(sample(en, hi));

    expect(breaks('both-languages', 'Save', 'Save the project')).toBe(true);
    expect(breaks('both-languages', 'Save the project', 'Save the project')).toBe(true);
    expect(breaks('both-languages', 'Save the project', '')).toBe(true);
    expect(breaks('both-languages', '{n} of {total}', '{total} में से {n}')).toBe(false);
    expect(breaks('both-languages', '{count} items', '{count}')).toBe(true);
    expect(breaks('both-languages', 'Save the project', 'प्रोजेक्ट सहेजें')).toBe(false);
    expect(breaks('both-languages', 'P1', 'P1')).toBe(false);

    expect(breaks('latin-digits', '5 of 75', '७५ में से ५')).toBe(true);
    expect(breaks('latin-digits', '5 of 75', '75 में से 5')).toBe(false);

    expect(breaks('middle-dot', 'Column · P1', 'कॉलम · P1')).toBe(true);
    expect(breaks('middle-dot', 'Column P1', 'कॉलम P1')).toBe(false);

    expect(breaks('arrow', 'Grid 1 → 2', 'ग्रिड')).toBe(true);
    expect(breaks('arrow', 'Open ›', 'खोलें')).toBe(true);
    expect(breaks('arrow', 'Grid 1 to 2', 'ग्रिड 1 से 2')).toBe(false);

    expect(breaks('spaced-dash', 'Result — all clear', 'नतीजा')).toBe(true);
    expect(breaks('spaced-dash', 'Result', 'नतीजा – साफ़')).toBe(true);
    expect(breaks('spaced-dash', 'Grid A-B', 'ग्रिड A-B')).toBe(false);

    expect(breaks('capitals', 'THIS WAY UP', 'ऊपर')).toBe(true);
    expect(breaks('capitals', 'Read the JSON, scan the QR', 'पढ़ें')).toBe(false);

    expect(breaks('colour-word', 'Mark the red ones', 'x')).toBe(true);
    expect(breaks('colour-word', 'Shared', 'हरा निशान')).toBe(true);
    expect(breaks('colour-word', 'Credit', 'सीमा')).toBe(false);
    expect(breaks('colour-word', 'Greenfield', 'x')).toBe(false);

    expect(breaks('retired-word', 'That is not a sign-off.', 'यह मंज़ूरी नहीं है।')).toBe(true);
    expect(breaks('retired-word', 'That is not a sign‑off.', 'यह मंज़ूरी नहीं है।')).toBe(false);
    expect(breaks('retired-word', 'It matches the drawing', 'x')).toBe(true);
    expect(breaks('retired-word', 'Within ±5 cm', 'x')).toBe(true);
    expect(breaks('retired-word', 'It can’t be read', 'x')).toBe(true);
    expect(breaks('retired-word', 'Seen built', 'बना दिखा')).toBe(false);

    expect(breaks('emoji', 'Done ✅', 'x')).toBe(true);
    expect(breaks('emoji', 'Done', 'पूरा')).toBe(false);
  });

  it('cuts comments out of a source and keeps the text', () => {
    const text = sourceText('web/src/copy-strings.ts');
    expect(text).not.toContain('The text of a source file');
    expect(text).toContain('export function sourceText');
  });
});
