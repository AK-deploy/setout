import { describe, expect, it } from 'vitest';
import { SITE } from './site-words';

const holes = (s: string): string[] => s.match(/\{[a-z]+\}/g)?.sort() ?? [];

describe('the words of the virtual site', () => {
  const pairs = Object.entries(SITE);

  it('has both languages in every pair, the Hindi in Devanagari, the same placeholders on both sides', () => {
    for (const [key, [en, hi]] of pairs) {
      expect(en, key).not.toBe('');
      expect(hi, key).toMatch(/[ऀ-ॿ]/);
      expect(holes(hi), key).toEqual(holes(en));
    }
  });

  it('says the fixed words', () => {
    expect([...SITE.check]).toEqual(['Check as-built', 'बने काम की जाँच']);
    expect([...SITE.stop]).toEqual(['Stop', 'रोकें']);
    expect(SITE.checking[0]).toBe('Checking');
    expect([...SITE.answerReady]).toEqual(['Answer ready', 'जवाब आ गया']);
  });

  it('holds no drag word, no middle dot and no Devanagari digit', () => {
    for (const [key, pair] of pairs) {
      for (const side of pair) {
        expect(side, key).not.toMatch(/drag|Drag|खींच|·|[०-९]/);
      }
    }
  });
});
