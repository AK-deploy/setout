import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';

const anthropic = { MODEL_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'k', MODEL_SPEND_CAP_USD: '140' };

describe('loadConfig: which provider', () => {
  it('is none with nothing set, and with an empty key', () => {
    expect(loadConfig({}).provider).toBe('none');
    expect(loadConfig({ GEMINI_API_KEY: '' }).provider).toBe('none');
  });

  it('is none when MODEL_PROVIDER says none, even with both keys set, and asks for no cap', () => {
    const config = loadConfig({ MODEL_PROVIDER: 'none', ANTHROPIC_API_KEY: 'a', GEMINI_API_KEY: 'g' });
    expect(config.provider).toBe('none');
    expect(config.spendCapUsd).toBeUndefined();
    expect(config.ledgerFile.endsWith(path.join('ledger', 'model-calls.jsonl'))).toBe(true);
  });

  it('refuses to choose from the key that is present', () => {
    expect(() => loadConfig({ ANTHROPIC_API_KEY: 'a' })).toThrow('MODEL_PROVIDER is not set, but ANTHROPIC_API_KEY is. Set MODEL_PROVIDER to anthropic, gemini or none.');
    expect(() => loadConfig({ GEMINI_API_KEY: 'g' })).toThrow('MODEL_PROVIDER is not set, but GEMINI_API_KEY is. Set MODEL_PROVIDER to anthropic, gemini or none.');
    expect(() => loadConfig({ ANTHROPIC_API_KEY: 'a', GEMINI_API_KEY: 'g' })).toThrow('MODEL_PROVIDER is not set, but ANTHROPIC_API_KEY is.');
  });

  it('refuses any other name', () => {
    expect(() => loadConfig({ MODEL_PROVIDER: 'claude' })).toThrow('MODEL_PROVIDER must be anthropic, gemini or none, got "claude"');
  });

  it('refuses a provider without its key, and never yields the other one', () => {
    expect(() => loadConfig({ MODEL_PROVIDER: 'anthropic', MODEL_SPEND_CAP_USD: '10' })).toThrow('MODEL_PROVIDER is anthropic but ANTHROPIC_API_KEY is not set');
    expect(() => loadConfig({ MODEL_PROVIDER: 'gemini', MODEL_SPEND_CAP_USD: '10' })).toThrow('MODEL_PROVIDER is gemini but GEMINI_API_KEY is not set');
    let provider: string | undefined;
    expect(() => {
      provider = loadConfig({ MODEL_PROVIDER: 'anthropic', GEMINI_API_KEY: 'g', MODEL_SPEND_CAP_USD: '10' }).provider;
    }).toThrow('MODEL_PROVIDER is anthropic but ANTHROPIC_API_KEY is not set');
    expect(provider).toBeUndefined();
  });
});

describe('loadConfig: Claude settings', () => {
  it('gives the defaults and the table prices', () => {
    const config = loadConfig(anthropic);
    expect(config.provider).toBe('anthropic');
    expect(config.anthropicModel).toBe('claude-opus-5-5');
    expect(config.anthropicEffort).toBe('low');
    expect(config.spendCapUsd).toBe(140);
    expect(config.priceInPerM).toBe(4);
    expect(config.priceOutPerM).toBe(20);
  });

  it('accepts a model that has a price and refuses one that has none', () => {
    expect(loadConfig({ ...anthropic, ANTHROPIC_MODEL: 'claude-haiku-5-5' }).priceInPerM).toBe(0.1);
    expect(() => loadConfig({ ...anthropic, ANTHROPIC_MODEL: 'claude-3' })).toThrow(
      'ANTHROPIC_MODEL "claude-3" has no price in server/ai/prices.ts. Use one of: claude-opus-5-5, claude-sonnet-5-5, claude-haiku-5-5.',
    );
  });

  it('refuses an effort outside the five', () => {
    expect(loadConfig({ ...anthropic, ANTHROPIC_EFFORT: 'xhigh' }).anthropicEffort).toBe('xhigh');
    expect(() => loadConfig({ ...anthropic, ANTHROPIC_EFFORT: 'fast' })).toThrow('ANTHROPIC_EFFORT must be low, medium, high, xhigh or max');
  });
});

describe('loadConfig: the spending cap', () => {
  it('must be set for a model provider, with no default', () => {
    expect(() => loadConfig({ MODEL_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'k' })).toThrow('MODEL_SPEND_CAP_USD must be set when MODEL_PROVIDER is anthropic or gemini');
    expect(() => loadConfig({ MODEL_PROVIDER: 'gemini', GEMINI_API_KEY: 'g' })).toThrow('MODEL_SPEND_CAP_USD must be set when MODEL_PROVIDER is anthropic or gemini');
  });

  it('must be a number above 0 and at most 100000', () => {
    const sentence = (got: string) => `MODEL_SPEND_CAP_USD must be a number above 0 and at most 100000, got "${got}"`;
    expect(() => loadConfig({ ...anthropic, MODEL_SPEND_CAP_USD: '0' })).toThrow(sentence('0'));
    expect(() => loadConfig({ ...anthropic, MODEL_SPEND_CAP_USD: 'abc' })).toThrow(sentence('abc'));
    expect(() => loadConfig({ ...anthropic, MODEL_SPEND_CAP_USD: '100001' })).toThrow(sentence('100001'));
  });

  it('keeps the environment prices for gemini', () => {
    const config = loadConfig({ MODEL_PROVIDER: 'gemini', GEMINI_API_KEY: 'g', MODEL_SPEND_CAP_USD: '5', PRICE_IN_PER_M_USD: '1', PRICE_OUT_PER_M_USD: '3' });
    expect(config.priceInPerM).toBe(1);
    expect(config.priceOutPerM).toBe(3);
  });
});

describe('loadConfig: the time a check is given', () => {
  it('is 55 seconds with no CHECK_BUDGET_MS set, under the 60 seconds a client waits', () => {
    expect(loadConfig({}).checkBudgetMs).toBe(55000);
  });

  it('keeps a value that is set', () => {
    expect(loadConfig({ CHECK_BUDGET_MS: '40000' }).checkBudgetMs).toBe(40000);
  });
});

describe('loadConfig: the commit', () => {
  it('reads APP_COMMIT, and has none when it is empty or not set', () => {
    expect(loadConfig({ APP_COMMIT: ' 0123456789abcdef0123456789abcdef01234567 ' }).appCommit).toBe('0123456789abcdef0123456789abcdef01234567');
    expect(loadConfig({ APP_COMMIT: '' }).appCommit).toBeUndefined();
    expect(loadConfig({}).appCommit).toBeUndefined();
  });
});

describe('loadConfig: records stored without asking a model', () => {
  it('allows 1000 a day with no STORED_PER_DAY set, keeps a value that is set, and refuses 0', () => {
    expect(loadConfig({}).storedPerDay).toBe(1000);
    expect(loadConfig({ STORED_PER_DAY: '25' }).storedPerDay).toBe(25);
    expect(() => loadConfig({ STORED_PER_DAY: '0' })).toThrow('STORED_PER_DAY must be a number between 1 and 1000000, got "0"');
  });
});
