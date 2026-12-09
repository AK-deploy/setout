import { describe, expect, it } from 'vitest';
import { pairHeight } from './pair-fit';

describe('pairHeight', () => {
  it('keeps the base when the finding fits', () => {
    expect(pairHeight(0)).toBe(150);
    expect(pairHeight(-10)).toBe(150);
  });

  it('takes the overflow off the base, in whole pixels', () => {
    expect(pairHeight(20)).toBe(130);
    expect(pairHeight(20.5)).toBe(129);
  });

  it('never goes under the minimum', () => {
    expect(pairHeight(90)).toBe(112);
    expect(pairHeight(1000)).toBe(112);
  });
});
