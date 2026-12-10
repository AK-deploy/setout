import { describe, expect, it } from 'vitest';
import { S8_WORDS } from './s8-words';

const PAIRS = Object.entries(S8_WORDS) as [string, readonly [string, string]][];

describe('S8 words', () => {
  it('every word has both languages', () => {
    for (const [key, [en, hi]] of PAIRS) {
      expect(en.length, key).toBeGreaterThan(0);
      expect(hi.length, key).toBeGreaterThan(0);
      expect(hi, key).toMatch(/[ऄ-ह]/);
      expect(en, key).toBe(en.trim());
      expect(hi, key).toBe(hi.trim());
    }
  });

  it('the seen words are short', () => {
    for (const key of ['read', 'sample', 'plan', 'section', 'column', 'beam', 'place', 'save'] as const) {
      const [en, hi] = S8_WORDS[key];
      expect(en.split(/\s+/).length, key).toBeLessThanOrEqual(3);
      expect(en, key).not.toMatch(/[.?!]$/);
      expect(hi, key).not.toMatch(/[.?!।]$/);
    }
  });

  it('the retired sentences are not here', () => {
    const all = JSON.stringify(S8_WORDS);
    for (const retired of [/until you save/i, /sizes in mm/i, /upload the/i, /photo, scan or pdf/i, /nothing is saved/i]) {
      expect(all).not.toMatch(retired);
    }
  });

  it("the words are the design's", () => {
    expect(S8_WORDS.read).toEqual(['Read a drawing', 'ड्रॉइंग से भरें']);
    expect(S8_WORDS.place).toEqual(['Place QR sheets', 'QR शीट लगाएँ']);
    expect(S8_WORDS.save).toEqual(['Save', 'सेव करें']);
    expect(S8_WORDS.check).toEqual(['Check this figure', 'यह आँकड़ा जाँचें']);
    expect(S8_WORDS.mm).toEqual(['All sizes in millimetres', 'सभी नाप मिलीमीटर में']);
  });
});
