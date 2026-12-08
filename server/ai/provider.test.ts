import { describe, expect, it } from 'vitest';
import { ModelCallError, ProviderBusyError, addUsage, failureOf } from './provider.js';
import { StandInProvider } from './standin.js';

describe('addUsage', () => {
  it('leaves out the extra fields when neither side has them', () => {
    const sum = addUsage({ calls: 1, inputTokens: 10, outputTokens: 5 }, { calls: 2, inputTokens: 20, outputTokens: 7 });
    expect(sum).toEqual({ calls: 3, inputTokens: 30, outputTokens: 12 });
    for (const key of ['cacheReadTokens', 'cacheWriteTokens', 'thinkingTokens', 'costUsd']) expect(sum).not.toHaveProperty(key);
  });

  it('keeps a cost that only one side has', () => {
    const sum = addUsage({ calls: 1, inputTokens: 1, outputTokens: 1, costUsd: 0.01 }, { calls: 1, inputTokens: 1, outputTokens: 1 });
    expect(sum.costUsd).toBe(0.01);
  });

  it('adds cache and thinking tokens present on both sides', () => {
    const a = { calls: 1, inputTokens: 100, outputTokens: 50, cacheReadTokens: 30, cacheWriteTokens: 10, thinkingTokens: 20 };
    const b = { calls: 1, inputTokens: 100, outputTokens: 50, cacheReadTokens: 40, cacheWriteTokens: 5, thinkingTokens: 15 };
    const sum = addUsage(a, b);
    expect(sum.cacheReadTokens).toBe(70);
    expect(sum.cacheWriteTokens).toBe(15);
    expect(sum.thinkingTokens).toBe(35);
  });
});

describe('typed failures', () => {
  it('makes ProviderBusyError a busy ModelCallError', () => {
    const err = new ProviderBusyError('x');
    expect(err).toBeInstanceOf(ModelCallError);
    expect(err.outcome).toBe('busy');
    expect(err.message).toBe('x');
  });

  it('reads the failure of a ModelCallError and leaves status and usage out', () => {
    const err = new ModelCallError('budget_reached', 'm', { spentUsd: 1, capUsd: 2, status: 0 });
    expect(failureOf(err)).toEqual({ outcome: 'budget_reached', message: 'm', spentUsd: 1, capUsd: 2 });
  });

  it('has no failure for any other error', () => {
    expect(failureOf(new Error('x'))).toBeUndefined();
  });
});

describe('the provider used when no model is connected', () => {
  const provider = new StandInProvider();
  const signal = new AbortController().signal;
  const schema = { type: 'object' as const, properties: {}, required: [] };
  const task = { system: 's', user: 'u', schema };

  it('has mode standin and model none', () => {
    expect(provider.mode).toBe('standin');
    expect(provider.model).toBe('none');
  });

  it('cannot look, write or read', async () => {
    await expect(provider.look([], signal)).rejects.toThrow('No AI model is connected.');
    await expect(provider.text(task, signal)).rejects.toThrow('No AI model is connected.');
    await expect(provider.read({ ...task, file: { mimeType: 'application/pdf', data: Buffer.from('x') } }, signal)).rejects.toThrow('No AI model is connected.');
  });
});
