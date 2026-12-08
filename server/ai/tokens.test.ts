import { describe, expect, it } from 'vitest';
import { jpeg } from '../testing.js';
import { imageTokens, resizedSize, textTokenBound, visualTokens } from './tokens.js';

describe('resizedSize', () => {
  it('matches the reference examples', () => {
    expect(resizedSize(1920, 1080, 1568, 1568)).toEqual([1456, 819]);
    expect(resizedSize(1075, 1520, 1568, 1568)).toEqual([924, 1307]);
  });

  it('matches the product sizes', () => {
    expect(resizedSize(2309, 1732)).toEqual([2212, 1659]);
    expect(visualTokens(2212, 1659)).toBe(4740);
    expect(resizedSize(3000, 2119)).toEqual([2296, 1622]);
    expect(visualTokens(3000, 2119)).toBe(4756);
  });
});

describe('visualTokens', () => {
  it('counts 28 px squares', () => {
    expect(visualTokens(1168, 384)).toBe(588);
    expect(visualTokens(1600, 1200)).toBe(2494);
  });
});

describe('imageTokens', () => {
  it('reads the size from the picture', async () => {
    expect(await imageTokens(await jpeg(1168, 384))).toBe(588);
  });
});

describe('textTokenBound', () => {
  it('counts UTF-8 bytes', () => {
    expect(textTokenBound('ab', 'ख')).toBe(5);
  });
});
