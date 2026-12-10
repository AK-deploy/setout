// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  BUDGET,
  NEED_HEADLINE,
  allowed,
  checkBudget,
  headings,
  inside,
  latinInHindi,
  longLabels,
  longPlaceholders,
  parse,
  retired,
  seenWords,
  sentences,
  unnamed,
} from './screen-rules';

describe('the text rules, on samples', () => {
  it('seen words', () => {
    expect(
      seenWords(parse('<p>Column B3 <span class="sr">not built</span> second floor +6.450 19 P-1 8 mm F3</p>')),
    ).toEqual(['Column', 'second', 'floor', 'mm']);
    expect(seenWords(parse('<button aria-label="Turn left"></button>'))).toEqual([]);
    expect(
      seenWords(parse('<select><option>All</option><option>Second floor</option></select>')),
    ).toEqual(['All']);
    expect(seenWords(parse('<div class="pr-print">Record of one check</div>'))).toEqual([]);
    expect(seenWords(parse('<p>कॉलम B3, दूसरी मंज़िल</p>'))).toEqual(['कॉलम', 'दूसरी', 'मंज़िल']);
  });

  it('budgets', () => {
    expect(allowed(24, 'en')).toBe(24);
    expect(allowed(24, 'hi')).toBe(28);
    expect(allowed(2, 'hi')).toBe(3);
    expect(BUDGET.s3 + 8 * BUDGET.s3PerFinding).toBe(66);
  });

  it('headings', () => {
    const h = headings(parse('<h1 class="sr">Virtual site</h1><h2>Plan</h2>'));
    expect(h.h1).toEqual([['Virtual', 'site']]);
    expect(h.h2).toEqual([['Plan']]);
    expect(NEED_HEADLINE.test('8 of 75 need a person')).toBe(true);
    expect(NEED_HEADLINE.test('1 of 75 needs a person')).toBe(true);
    expect(NEED_HEADLINE.test('75 में से 8 ख़ुद देखें')).toBe(true);
    expect(NEED_HEADLINE.test('8 of 75 need a person today')).toBe(false);
  });

  it('labels', () => {
    const out = longLabels(
      parse('<a class="key">Start with</a><button class="key">Save and get the QR sheets</button>'),
    );
    expect(out).toHaveLength(1);
    expect(out[0]).toContain('Save and get the QR sheets');
  });

  it('sentences', () => {
    const page = parse(
      '<p>Stop loading that bay.</p><p class="why">A column that is not there leaves the beams without support.</p><p class="notice">No AI model is connected.</p><h1>Right unit, right place</h1>',
    );
    expect(sentences(page)).toEqual(['Stop loading that bay.']);
    expect(sentences(page, ['Stop loading that bay.'])).toEqual([]);
  });

  it('the inside', () => {
    const page = parse(
      '<p>claude-opus-5-5 saw: a gap</p><p>29 s</p><p>0.95</p><p>₹32</p><dl class="rec"><dd>gemini-3.5-flash, 96 seconds</dd></dl>',
    );
    expect(inside(page)).toEqual(['claude-opus-5-5 saw: a gap', '0.95', '₹32']);
    expect(inside(parse('<p>दोनों जाँच सहमत</p>'))).toHaveLength(1);
  });

  it('retired shapes', () => {
    expect(retired('Tap an element on the model to see its schedule data.')).toHaveLength(2);
    expect(retired('Nothing is saved until you save.')).toHaveLength(2);
    expect(retired('आपके भेजने तक कुछ नहीं जाता।')).toHaveLength(1);
    expect(retired('Nothing was sent.')).toHaveLength(0);
    expect(retired('Start camera')).toHaveLength(0);
    expect(retired('Check a unit')).toHaveLength(0);
    expect(retired('adjust')).toHaveLength(0);
  });

  it('placeholders', () => {
    const out = longPlaceholders(
      parse(
        '<input placeholder="Project name"><input placeholder="Type the name of the project here."><textarea placeholder="Optional"></textarea>',
      ),
    );
    expect(out).toEqual(['Type the name of the project here.']);
  });

  it('Latin on a Hindi screen', () => {
    const page = parse(
      '<p>कॉलम B3 M25 Fe 500D 8 mm IS 456:2000 QR शीट Setout</p><p>Check again</p><p lang="en">The model gave no answer.</p>',
    );
    expect(latinInHindi(page, [])).toEqual(['Check', 'again']);
    expect(
      latinInHindi(parse('<p>Shanti Residency Block A</p>'), ['Shanti Residency Block A']),
    ).toEqual([]);
  });

  it('names of pictures', () => {
    expect(unnamed(parse('<svg></svg>'))).toHaveLength(1);
    expect(unnamed(parse('<svg aria-hidden="true"></svg>'))).toHaveLength(0);
    expect(unnamed(parse('<svg role="img" aria-label="Key plan: B3"></svg>'))).toHaveLength(0);
    expect(unnamed(parse('<span aria-hidden="true"><svg></svg></span>'))).toHaveLength(0);
    expect(unnamed(parse('<span aria-label="F3">F3</span>'))).toHaveLength(1);
    expect(unnamed(parse('<span role="img" aria-label="F3">F3</span>'))).toHaveLength(0);
    expect(unnamed(parse('<img alt="">'))).toHaveLength(0);
    expect(unnamed(parse('<img>'))).toHaveLength(1);
  });

  it('a screen over its budget is named, never hidden', () => {
    const r = checkBudget('s8-step2', 44, 26, {});
    expect(r).toContain('44');
    expect(r).toContain('26');
    expect(checkBudget('s8-step2', 44, 26, { 's8-step2': { words: 44, why: 'x' } })).toBeUndefined();
    expect(typeof checkBudget('s8-step2', 44, 26, { 's8-step2': { words: 40, why: 'x' } })).toBe('string');
    expect(checkBudget('s1', 20, 24, { s1: { words: 30, why: 'x' } })).toContain('delete the entry');
  });
});
