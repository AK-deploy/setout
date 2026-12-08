import { describe, expect, it } from 'vitest';
import { PRICES, PRICES_READ_ON, callCostUsd, geminiPrice, priceOf, toInr, worstCaseUsd } from './prices.js';

describe('prices', () => {
  it('prices a call with no cache', () => {
    expect(callCostUsd(PRICES['claude-opus-5-5']!, { calls: 1, inputTokens: 1_000_000, outputTokens: 1_000_000 })).toBe(24);
  });

  it('prices cache reads and writes at their own rates', () => {
    const usage = { calls: 1, inputTokens: 1_000_000, outputTokens: 1_000_000, cacheReadTokens: 400_000, cacheWriteTokens: 100_000 };
    expect(callCostUsd(PRICES['claude-opus-5-5']!, usage)).toBeCloseTo(0.5 * 4 + 0.4 * 0.2 + 0.1 * 5 + 20, 6);
    expect(callCostUsd(PRICES['claude-opus-5-5']!, usage)).toBe(22.58);
  });

  it('switches Haiku to the high card above 100,000 prompt tokens', () => {
    const haiku = PRICES['claude-haiku-5-5']!;
    expect(callCostUsd(haiku, { calls: 1, inputTokens: 100_000, outputTokens: 0 })).toBe(0.01);
    expect(callCostUsd(haiku, { calls: 1, inputTokens: 100_001, outputTokens: 0 })).toBe(0.050001);
  });

  it('turns dollars into rupees to the paisa', () => {
    expect(toInr(0.0451, 88)).toBe(3.97);
  });

  it('knows exactly three models and no default', () => {
    expect(priceOf('claude-opus-5-5')).toBeDefined();
    expect(priceOf('made-up')).toBeUndefined();
    expect(priceOf('toString')).toBeUndefined();
    expect(Object.keys(PRICES).sort()).toEqual(['claude-haiku-5-5', 'claude-opus-5-5', 'claude-sonnet-5-5']);
    expect(PRICES_READ_ON).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('bounds a call on the dearer rate card', () => {
    expect(worstCaseUsd(PRICES['claude-haiku-5-5']!, { inputTokens: 1_000_000, outputTokens: 0 })).toBe(0.5);
    expect(worstCaseUsd(PRICES['claude-opus-5-5']!, { inputTokens: 1_000_000, outputTokens: 1_000_000 })).toBe(24);
  });

  it('prices Gemini from configuration', () => {
    const price = geminiPrice({ priceInPerM: 0.3, priceOutPerM: 2.5 });
    expect(callCostUsd(price, { calls: 1, inputTokens: 1_000_000, outputTokens: 1_000_000 })).toBe(2.8);
  });
});
