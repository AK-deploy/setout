/** Every setting comes from the environment. `.env.example` documents each one. */

export interface Config {
  port: number;
  host: string;
  appVersion: string;
  geminiApiKey: string | undefined;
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

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const models = (env.GEMINI_MODELS ?? 'gemini-3.8-flash,gemini-3.5-flash,gemini-3.5-flash-lite')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);
  if (models.length === 0) throw new Error('GEMINI_MODELS must name at least one model');
  const thinking = (env.GEMINI_THINKING ?? 'low') as Config['thinking'];
  if (!['off', 'low', 'medium', 'high'].includes(thinking)) throw new Error('GEMINI_THINKING must be off, low, medium or high');
  return {
    port: int(env, 'PORT', 8080, 1, 65535),
    host: env.HOST ?? '0.0.0.0',
    appVersion: env.APP_VERSION ?? '0.1.0',
    geminiApiKey: env.GEMINI_API_KEY?.trim() || undefined,
    models,
    thinking,
    modelConcurrency: int(env, 'MODEL_CONCURRENCY', 8, 1, 64),
    priceInPerM: int(env, 'PRICE_IN_PER_M_USD', 0.3, 0, 1000),
    priceOutPerM: int(env, 'PRICE_OUT_PER_M_USD', 2.5, 0, 1000),
    usdInr: int(env, 'USD_INR', 88, 1, 1000),
    dataDir: env.DATA_DIR?.trim() || './data',
    webDir: env.WEB_DIR ?? './dist/web',
    retentionDays: int(env, 'RETENTION_DAYS', 30, 1, 365),
    checksPerIpPerHour: int(env, 'CHECKS_PER_IP_PER_HOUR', 30, 1, 100000),
    checksPerDay: int(env, 'CHECKS_PER_DAY', 300, 1, 1000000),
    textPerDay: int(env, 'TEXT_PER_DAY', 300, 1, 1000000),
    secondLook: (env.SECOND_LOOK ?? 'on') !== 'off',
    lookBatch: int(env, 'LOOK_BATCH', 8, 1, 24),
    secondLookBatch: int(env, 'SECOND_LOOK_BATCH', 4, 1, 16),
    checkBudgetMs: int(env, 'CHECK_BUDGET_MS', 100000, 5000, 300000),
    lookAttemptMs: int(env, 'LOOK_ATTEMPT_MS', 30000, 5000, 300000),
    region: env.REGION ?? 'local',
    publicUrl: env.PUBLIC_URL?.replace(/\/+$/, '') || undefined,
  };
}
