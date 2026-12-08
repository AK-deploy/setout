import { existsSync } from 'node:fs';
import { appendFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../config.js';
import { createProvider } from './select.js';

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'select-'));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

const config = (env: Record<string, string>) => loadConfig({ DATA_DIR: dir, WEB_DIR: '/nonexistent', ...env });
const ledgerFile = () => path.join(dir, 'ledger', 'model-calls.jsonl');

describe('createProvider', () => {
  it('none: a stand-in with no spend and no ledger file', async () => {
    const provider = await createProvider(config({}));
    expect(provider.mode).toBe('standin');
    expect(provider.spend).toBeUndefined();
    expect(existsSync(ledgerFile())).toBe(false);
  });

  it('anthropic: live, Opus by default, cap 140, ledger file created', async () => {
    const provider = await createProvider(config({ MODEL_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'k', MODEL_SPEND_CAP_USD: '140' }));
    expect(provider.mode).toBe('live');
    expect(provider.model).toBe('claude-opus-5-5');
    expect(provider.spend?.()).toEqual({ capUsd: 140, spentUsd: 0, leftUsd: 140, reached: false });
    expect(existsSync(ledgerFile())).toBe(true);
  });

  it('gemini: live, the first configured model', async () => {
    const provider = await createProvider(config({ MODEL_PROVIDER: 'gemini', GEMINI_API_KEY: 'g', MODEL_SPEND_CAP_USD: '5' }));
    expect(provider.mode).toBe('live');
    expect(provider.model).toBe('gemini-3.8-flash');
    expect(provider.spend?.().capUsd).toBe(5);
  });

  it('a ledger that already holds the cap says the cap is reached', async () => {
    await mkdir(path.dirname(ledgerFile()), { recursive: true });
    const line = {
      at: '2026-12-09T00:00:00.000Z',
      provider: 'anthropic',
      model: 'claude-opus-5-5',
      kind: 'look',
      purpose: 'first_look',
      outcome: 'ok',
      ms: 1,
      inputTokens: 1,
      outputTokens: 1,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      costUsd: 140,
      costBasis: 'reported',
      usdInr: 88,
      costInr: 12320,
    };
    await appendFile(ledgerFile(), `${JSON.stringify(line)}\n`);
    const provider = await createProvider(config({ MODEL_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'k', MODEL_SPEND_CAP_USD: '140' }));
    expect(provider.spend?.()).toMatchObject({ spentUsd: 140, leftUsd: 0, reached: true });
  });
});
