import { describe, expect, it } from 'vitest';
import { CREW_LANGUAGES, LANGUAGE_CODES, hasWording, languageLabel, languageName, wordedLanguage } from './languages.js';

const find = (code: string) => CREW_LANGUAGES.find((l) => l.code === code)!;

describe('crew languages', () => {
  it('twelve languages, unchanged', () => {
    expect([...LANGUAGE_CODES]).toEqual(['en', 'hi', 'mr', 'gu', 'bn', 'ta', 'te', 'kn', 'ml', 'pa', 'or', 'ur']);
    expect(languageName('ta')).toBe('Tamil');
  });

  it('two have wording', () => {
    expect(hasWording('en')).toBe(true);
    expect(hasWording('hi')).toBe(true);
    const others = LANGUAGE_CODES.filter((c) => c !== 'en' && c !== 'hi');
    expect(others).toHaveLength(10);
    for (const code of others) expect(hasWording(code)).toBe(false);
    expect(wordedLanguage('hi')).toBe('hi');
    expect(wordedLanguage('en')).toBe('en');
    for (const code of others) expect(wordedLanguage(code)).toBe('en');
  });

  it('option text', () => {
    expect(languageLabel(find('en'))).toBe('English');
    expect(languageLabel(find('hi'))).toBe('हिन्दी Hindi');
    expect(languageLabel(find('ta'))).toBe('தமிழ் Tamil');
  });
});
