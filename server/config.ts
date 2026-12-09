import path from 'node:path';
import { PRICES, priceOf } from './ai/prices.js';

/** Every setting comes from the environment. `.env.example` documents each one. */

export type ProviderName = 'anthropic' | 'gemini' | 'none';

export interface Config {
  port: number;
  host: string;
  appVersion: string;
  /** The commit this server was built from, set by scripts/serve-build.sh; the measuring runner checks it. */
  appCommit: string | undefined;
  /** Which model answers: set by MODEL_PROVIDER, never chosen from which key is present. */
  provider: ProviderName;
  geminiApiKey: string | undefined;
  anthropicApiKey: string | undefined;
  /** The Claude model; it must have a row in server/ai/prices.ts. */
  anthropicModel: string;
  /** How much Claude may think before answering. */
  anthropicEffort: 'low' | 'medium' | 'high' | 'xhigh' | 'max';
  /** The most the model may cost in all, US dollars. Undefined only when the provider is none. */
  spendCapUsd: number | undefined;
  /** The file that records every model call and its cost. */
  ledgerFile: string;
  /** Models to try in order. The first is the main one; the rest are fallbacks when it is busy. */
  models: string[];
  /** How much the model may reason before answering: off, low, medium or high. */
  thinking: 'off' | 'low' | 'medium' | 'high';
  /** Most model calls in flight at once. */
  modelConcurrency: number;
  /** List prices in US dollars per million tokens, used only to estimate what a check cost. */
  priceInPerM: number;
  priceOutPerM: number;
  usdInr: number;
  dataDir: string;
  webDir: string;
  retentionDays: number;
  checksPerIpPerHour: number;
  checksPerDay: number;
  textPerDay: number;
  /** Most records a day, in all, that are stored without asking a model: unit checks about a pad or with no model connected, and new projects. */
  storedPerDay: number;
  secondLook: boolean;
  /** Elements judged in one model call on the first look, and on the second. */
  lookBatch: number;
  secondLookBatch: number;
  /** Longest a whole check may take, milliseconds. */
  checkBudgetMs: number;
  /** Longest one model call for a look may take before the next model is tried, milliseconds. */
  lookAttemptMs: number;
  region: string;
  publicUrl: string | undefined;
}

function int(env: NodeJS.ProcessEnv, name: string, fallback: number, min: number, max: number): number {
  const raw = env[name];
  if (raw === undefined || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < min || n > max) {
    throw new Error(`${name} must be a number between ${min} and ${max}, got "${raw}"`);
  }
  return n;
}

const PROVIDERS: readonly ProviderName[] = ['anthropic', 'gemini', 'none'];
const EFFORTS: readonly Config['anthropicEffort'][] = ['low', 'medium', 'high', 'xhigh', 'max'];

function chooseProvider(env: NodeJS.ProcessEnv, anthropicApiKey: string | undefined, geminiApiKey: string | undefined): ProviderName {
  const raw = env.MODEL_PROVIDER?.trim() ?? '';
  if (raw === '') {
    const keyName = anthropicApiKey ? 'ANTHROPIC_API_KEY' : geminiApiKey ? 'GEMINI_API_KEY' : undefined;
    if (keyName) throw new Error(`MODEL_PROVIDER is not set, but ${keyName} is. Set MODEL_PROVIDER to anthropic, gemini or none.`);
    return 'none';
  }
  const provider = PROVIDERS.find((p) => p === raw);
  if (!provider) throw new Error(`MODEL_PROVIDER must be anthropic, gemini or none, got "${raw}"`);
  if (provider === 'anthropic' && !anthropicApiKey) throw new Error('MODEL_PROVIDER is anthropic but ANTHROPIC_API_KEY is not set');
  if (provider === 'gemini' && !geminiApiKey) throw new Error('MODEL_PROVIDER is gemini but GEMINI_API_KEY is not set');
  return provider;
}

function spendCap(env: NodeJS.ProcessEnv, provider: ProviderName): number | undefined {
  const raw = env.MODEL_SPEND_CAP_USD?.trim() ?? '';
  if (raw === '') {
    if (provider !== 'none') throw new Error('MODEL_SPEND_CAP_USD must be set when MODEL_PROVIDER is anthropic or gemini');
    return undefined;
  }
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0 || n > 100000) throw new Error(`MODEL_SPEND_CAP_USD must be a number above 0 and at most 100000, got "${raw}"`);
  return n;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const models = (env.GEMINI_MODELS ?? 'gemini-3.8-flash,gemini-3.5-flash,gemini-3.5-flash-lite')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);
  if (models.length === 0) throw new Error('GEMINI_MODELS must name at least one model');
  const thinking = (env.GEMINI_THINKING ?? 'low') as Config['thinking'];
  if (!['off', 'low', 'medium', 'high'].includes(thinking)) throw new Error('GEMINI_THINKING must be off, low, medium or high');
  const geminiApiKey = env.GEMINI_API_KEY?.trim() || undefined;
  const anthropicApiKey = env.ANTHROPIC_API_KEY?.trim() || undefined;
  const provider = chooseProvider(env, anthropicApiKey, geminiApiKey);
  const anthropicModel = env.ANTHROPIC_MODEL?.trim() || 'claude-opus-5-5';
  const claudePrice = priceOf(anthropicModel);
  if (provider === 'anthropic' && !claudePrice) {
    throw new Error(`ANTHROPIC_MODEL "${anthropicModel}" has no price in server/ai/prices.ts. Use one of: ${Object.keys(PRICES).join(', ')}.`);
  }
  const effort = env.ANTHROPIC_EFFORT?.trim() || 'low';
  const anthropicEffort = EFFORTS.find((e) => e === effort);
  if (!anthropicEffort) throw new Error('ANTHROPIC_EFFORT must be low, medium, high, xhigh or max');
  const spendCapUsd = spendCap(env, provider);
  const dataDir = env.DATA_DIR?.trim() || './data';
  const priceIn = int(env, 'PRICE_IN_PER_M_USD', 0.3, 0, 1000);
  const priceOut = int(env, 'PRICE_OUT_PER_M_USD', 2.5, 0, 1000);
  return {
    port: int(env, 'PORT', 8080, 1, 65535),
    host: env.HOST ?? '0.0.0.0',
    appVersion: env.APP_VERSION ?? '0.1.0',
    appCommit: env.APP_COMMIT?.trim() || undefined,
    provider,
    geminiApiKey,
    anthropicApiKey,
    anthropicModel,
    anthropicEffort,
    spendCapUsd,
    ledgerFile: path.join(dataDir, 'ledger', 'model-calls.jsonl'),
    models,
    thinking,
    modelConcurrency: int(env, 'MODEL_CONCURRENCY', 8, 1, 64),
    priceInPerM: provider === 'anthropic' && claudePrice ? claudePrice.inPerM : priceIn,
    priceOutPerM: provider === 'anthropic' && claudePrice ? claudePrice.outPerM : priceOut,
    usdInr: int(env, 'USD_INR', 88, 1, 1000),
    dataDir,
    webDir: env.WEB_DIR ?? './dist/web',
    retentionDays: int(env, 'RETENTION_DAYS', 30, 1, 365),
    checksPerIpPerHour: int(env, 'CHECKS_PER_IP_PER_HOUR', 30, 1, 100000),
    checksPerDay: int(env, 'CHECKS_PER_DAY', 300, 1, 1000000),
    textPerDay: int(env, 'TEXT_PER_DAY', 300, 1, 1000000),
    storedPerDay: int(env, 'STORED_PER_DAY', 1000, 1, 1000000),
    secondLook: (env.SECOND_LOOK ?? 'on') !== 'off',
    lookBatch: int(env, 'LOOK_BATCH', 8, 1, 24),
    secondLookBatch: int(env, 'SECOND_LOOK_BATCH', 4, 1, 16),
    checkBudgetMs: int(env, 'CHECK_BUDGET_MS', 55000, 5000, 300000),
    lookAttemptMs: int(env, 'LOOK_ATTEMPT_MS', 30000, 5000, 300000),
    region: env.REGION ?? 'local',
    publicUrl: env.PUBLIC_URL?.replace(/\/+$/, '') || undefined,
  };
}
