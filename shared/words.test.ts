import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { BRAND } from './brand.js';
import { STRUCTURE_KINDS, type ElementKind } from './types.js';
import {
  KIND,
  KIND_MANY,
  KIND_ONE,
  LIMITS,
  UNIT_ANSWER,
  WHERE,
  WORDS,
  elementName,
  kindCount,
  kindPair,
  needLine,
  plain,
  say,
  sentences,
  splitLabel,
  whereText,
  type Pair,
} from './words.js';

const TABLES: Record<string, Record<string, Pair>> = { WORDS, UNIT_ANSWER, KIND, KIND_MANY, KIND_ONE, WHERE };
const ENTRIES = Object.entries(TABLES).flatMap(([table, rows]) => Object.entries(rows).map(([key, pair]) => ({ table, key, pair })));
const names = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('the fixed vocabulary', () => {
  it('every entry has both languages', () => {
    expect(ENTRIES.length).toBeGreaterThan(100);
    for (const { table, key, pair } of ENTRIES) {
      expect(pair.en.length, `${table}.${key} en`).toBeGreaterThan(0);
      expect(pair.hi.length, `${table}.${key} hi`).toBeGreaterThan(0);
      if (table === 'WORDS' && key === 'appName') continue;
      const bare = pair.en.replace(/\{\w+\}/g, '');
      if (/[A-Za-z]{4}/.test(bare)) expect(pair.hi, `${table}.${key} hi has Devanagari`).toMatch(/[ऀ-ॿ]/);
    }
  });

  it('has the 81 words and the four unit answers', () => {
    expect(Object.keys(WORDS)).toHaveLength(81);
    expect(Object.keys(UNIT_ANSWER)).toHaveLength(4);
  });

  it('says the revised sentences', () => {
    expect(say(WORDS.saidTable, 'en')).toBe('From the rule table:');
    expect(say(WORDS.saidTable, 'hi')).toBe('नियम तालिका से:');
    expect(WORDS.worstFirst.en).toBe('Worst first, by severity');
    expect(LIMITS.simExact(17, 19)).toEqual(['Outlines exact. On a photo: about 17 cm at 19 m.', 'यहाँ आउटलाइन सटीक हैं। फ़ोटो पर: 19 m पर लगभग 17 cm।']);
    expect(LIMITS.outline(17, 19)[1]).toBe('19 m पर आउटलाइन लगभग 17 cm के अंदर।');
    expect(whereText('Level 3 plant room', 'hi')).toBe('लेवल 3 प्लांट रूम');
    expect(whereText('Level 4 plant room', 'en')).toBe('Level 4 plant room');
  });

  it('the same placeholders on both sides', () => {
    for (const { table, key, pair } of ENTRIES) expect(names(pair.hi), `${table}.${key}`).toEqual(names(pair.en));
  });

  it('Latin digits, no middle dots, no arrows', () => {
    for (const { table, key, pair } of ENTRIES) {
      for (const text of [pair.en, pair.hi]) {
        expect(text, `${table}.${key}`).not.toMatch(/[०-९]/);
        expect(text, `${table}.${key}`).not.toContain('·');
        expect(text, `${table}.${key}`).not.toMatch(/[←-⇿⟰-⟿⤀-⥿]/);
      }
    }
  });

  it('the words that never change', () => {
    const fixed = [
      'Seen built. Position and size not checked from this photo.',
      'Confirm',
      'False alarm',
      'Nothing is sent until you send it.',
      'Visual check, not a survey.',
      'No AI model is connected.',
      'Nothing looked at this picture.',
    ];
    const wordsEn = Object.values(WORDS).map((p) => p.en);
    for (const en of fixed) expect(wordsEn, en).toContain(en);
    const unitEn = Object.values(UNIT_ANSWER).map((p) => p.en);
    for (const en of ['Right unit, right place', 'Right model, planned elsewhere', 'On no order', 'Cannot read the plate']) expect(unitEn, en).toContain(en);
    expect(say(WORDS.need, 'en', { n: 5, total: 75 })).toBe('5 of 75 need a person');
    expect(say(WORDS.need, 'hi', { n: 5, total: 75 })).toBe('75 में से 5 को इंसान देखे');
  });

  it('sign-off never breaks', () => {
    for (const en of [WORDS.rest.en, WORDS.restRepaired.en]) {
      expect(en).toContain('sign‑off');
      expect(en).not.toContain('sign-off');
    }
  });

  it('no retired word', () => {
    for (const { table, key, pair } of ENTRIES) {
      for (const text of [pair.en, pair.hi]) {
        expect(text, `${table}.${key}`).not.toMatch(/matches? the drawing/i);
        expect(text, `${table}.${key}`).not.toMatch(/placeholder/i);
        expect(text, `${table}.${key}`).not.toMatch(/can[’']t/i);
      }
    }
  });

  it('names', () => {
    expect(elementName('column', 'Column B3', 'hi')).toBe('कॉलम B3');
    expect(elementName('slab', 'Slab bay B2-C3', 'en')).toBe('Slab bay B2‑C3');
    expect(splitLabel('Column B3 · second floor')).toEqual({ what: 'Column B3', where: 'second floor' });
    expect(splitLabel('Column B3')).toEqual({ what: 'Column B3', where: '' });
    expect(whereText('second floor', 'hi')).toBe('दूसरी मंज़िल');
    expect(whereText('beside the lift', 'hi')).toBe('beside the lift');
    expect(kindCount('column', 23, 'en')).toBe('23 columns');
    expect(kindCount('slab', 1, 'en')).toBe('1 slab bay');
    expect(needLine(1, 75, 'en')).toBe('1 of 75 needs a person');
    expect(needLine(5, 75, 'en')).toBe('5 of 75 need a person');
    expect(LIMITS.outline(17, 19)[0]).toBe('Outlines within about 17 cm at 19 m.');
    expect(LIMITS.visual).toEqual([WORDS.limitVisual.en, WORDS.limitVisual.hi]);
    expect(plain('Shanti Residency · Block A')).toBe('Shanti Residency Block A');
    expect(sentences('70 show no difference. That is not a sign‑off.')).toHaveLength(2);
    expect(sentences('70 में कोई अंतर नहीं दिखा। यह मंज़ूरी नहीं है।')).toHaveLength(2);
  });

  it('an unknown {name} is left as it is', () => {
    expect(say({ en: '{n} of {total}', hi: '{n}' }, 'en', { n: 2 })).toBe('2 of {total}');
  });

  it('the name is the constant', () => {
    expect(WORDS.appName.en).toBe(BRAND.name);
    expect(WORDS.appName.hi).toBe(BRAND.name);
    expect(BRAND.name).toBe('Setout');
    expect(BRAND.slug).toBe('setout');
    for (const { table, key, pair } of ENTRIES) {
      for (const text of [pair.en, pair.hi]) {
        expect(text, `${table}.${key}`).not.toContain('Pramaan');
        expect(text, `${table}.${key}`).not.toContain('प्रमाण');
      }
    }
  });

  it('the kind tables are the structural kinds', () => {
    const kinds = [...STRUCTURE_KINDS].sort();
    expect(Object.keys(KIND).sort()).toEqual(kinds);
    expect(Object.keys(KIND_MANY).sort()).toEqual(kinds);
    expect(Object.keys(KIND_ONE).sort()).toEqual(kinds);
    expect(kindPair('pad' as unknown as ElementKind)).toBeUndefined();
    expect(kindPair('unit' as unknown as ElementKind)).toBeUndefined();
    expect(kindPair('column')).toBe(KIND.column);
    expect(elementName('unit' as unknown as ElementKind, 'CH-01', 'hi')).toBe('CH-01');
  });

  it('every fixed word is said somewhere', () => {
    const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
    const walk = (dir: string, out: string[] = []): string[] => {
      for (const name of readdirSync(dir)) {
        if (name === 'node_modules') continue;
        const full = join(dir, name);
        if (statSync(full).isDirectory()) walk(full, out);
        else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(full);
      }
      return out;
    };
    const files = ['web/src', 'server', 'shared'].flatMap((d) => walk(resolve(root, d))).filter((f) => relative(root, f) !== 'shared/words.ts');
    const text = files.map((f) => readFileSync(f, 'utf8')).join('\n');
    // A word chosen by a key held in data (WORDS[plan.ask]) is named by its key as a quoted literal; a limit is said through LIMITS.
    const LIMIT_KEY: Record<string, string> = { limitVisual: 'visual', limitOutline: 'outline', limitSim: 'sim', limitSimExact: 'simExact', limitCode: 'code' };
    // Said by the screens of the revision that come after the words: each leaves this list when its screen says it.
    const SAID_LATER = ['simSite', 'evGroup', 'evAltSite', 'evAltSimSite', 'evAltDrawing', 'notAssessedStop', 'notAssessedCalls', 'notAssessedWhich'];
    const unsaid = Object.keys(WORDS).filter((key) => {
      if (SAID_LATER.includes(key)) return false;
      if (new RegExp(`WORDS\\.${key}\\b`).test(text) || text.includes(`'${key}'`)) return false;
      const limit = LIMIT_KEY[key];
      return !(limit && new RegExp(`LIMITS\\.${limit}\\b`).test(text));
    });
    expect(unsaid, 'delete these from shared/words.ts, or say them').toEqual([]);
    for (const [name, table] of Object.entries({ UNIT_ANSWER, KIND, KIND_MANY, KIND_ONE, WHERE })) {
      expect(Object.keys(table).length).toBeGreaterThan(0);
      // KIND_MANY, KIND_ONE and WHERE are said through kindCount, elementName and whereText, which are in words.ts.
      const through: Record<string, string[]> = {
        UNIT_ANSWER: ['UNIT_ANSWER'],
        KIND: ['KIND', 'kindPair', 'elementName'],
        KIND_MANY: ['kindCount'],
        KIND_ONE: ['kindCount'],
        WHERE: ['whereText'],
      };
      expect(through[name]!.some((word) => new RegExp(`\\b${word}\\b`).test(text)), `${name} is said nowhere`).toBe(true);
    }
  });
});
