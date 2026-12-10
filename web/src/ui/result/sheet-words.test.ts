import { describe, expect, it } from 'vitest';
import { confirmedStamp, detailsWord, needParts, nextWord, planName, plateName, seenName, startWith } from './sheet-words';

const en = (a: string) => a;
const hi = (_a: string, b: string) => b;

describe('the words of the result sheet', () => {
  it('splits the answer into its parts', () => {
    expect(needParts(8, 75, en)).toEqual({ of: 'of 75', need: 'need a person', name: '8 of 75 need a person' });
    expect(needParts(8, 75, hi)).toEqual({ of: '75 में से', need: 'ख़ुद देखें', name: '75 में से 8 ख़ुद देखें' });
    expect(needParts(1, 75, en).name).toBe('1 of 75 needs a person');
    expect(needParts(1, 75, en).need).toBe('needs a person');
  });

  it('says the name of a seen-built figure', () => {
    expect(seenName(hi)).toBe('बना दिखा। जगह और साइज़ की जाँच नहीं हुई।');
  });

  it('names a plate for a screen reader', () => {
    expect(plateName(19, 'Column B3', 'second floor', 'Not built', 'en')).toBe('19, Column B3, second floor, not built');
    expect(plateName(19, 'कॉलम B3', 'दूसरी मंज़िल', 'नहीं बना', 'hi')).toBe('19, कॉलम B3, दूसरी मंज़िल, नहीं बना');
    expect(plateName(19, 'Column B3', '', 'Not built', 'en')).toBe('19, Column B3, not built');
  });

  it('names the key plan', () => {
    expect(planName('Column B3', 'P1', en)).toBe('Key plan: Column B3, seen from P1');
    expect(planName('Column B3', undefined, en)).toBe('Key plan: Column B3');
  });

  it('says the one-word labels in Hindi', () => {
    expect(detailsWord(hi)).toBe('ब्योरा');
    expect(startWith(hi)).toBe('शुरू करें');
    expect(nextWord(hi)).toBe('अगला');
    expect(confirmedStamp(hi)).toBe('पुष्टि हुई');
  });
});
