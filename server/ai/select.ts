import type { Config } from '../config.js';
import { AnthropicProvider } from './anthropic.js';
import { GeminiProvider } from './gemini.js';
import { Ledger } from './ledger.js';
import { MeteredProvider } from './metered.js';
import { geminiPrice, priceOf } from './prices.js';
import type { CallLog, Provider } from './provider.js';
import { StandInProvider } from './standin.js';

export interface CreateOptions {
  log?: (event: CallLog) => void;
  now?: () => Date;
}

/**
 * The provider that `config.provider` names, and no other. A key, a cap or a price that is missing
 * is an error with the same sentence `loadConfig` gives; it never turns into another provider.
 */
export async function createProvider(config: Config, options: CreateOptions = {}): Promise<Provider> {
  if (config.provider === 'none') return new StandInProvider();

  const { spendCapUsd } = config;
  if (spendCapUsd === undefined) throw new Error('MODEL_SPEND_CAP_USD must be set when MODEL_PROVIDER is anthropic or gemini');

  if (config.provider === 'gemini') {
    if (!config.geminiApiKey) throw new Error('MODEL_PROVIDER is gemini but GEMINI_API_KEY is not set');
    const inner = new GeminiProvider(config.geminiApiKey, config.models, {
      thinking: config.thinking,
      concurrency: config.modelConcurrency,
      attemptMs: { look: config.lookAttemptMs },
      log: options.log,
    });
    return new MeteredProvider(inner, {
      name: 'gemini',
      ledger: await Ledger.open(config.ledgerFile),
      capUsd: spendCapUsd,
      price: geminiPrice(config),
      usdInr: config.usdInr,
      now: options.now,
    });
  }

  if (!config.anthropicApiKey) throw new Error('MODEL_PROVIDER is anthropic but ANTHROPIC_API_KEY is not set');
  const price = priceOf(config.anthropicModel);
  if (!price) throw new Error(`ANTHROPIC_MODEL "${config.anthropicModel}" has no price in server/ai/prices.ts.`);
  const inner = new AnthropicProvider(config.anthropicApiKey, config.anthropicModel, {
    effort: config.anthropicEffort,
    concurrency: config.modelConcurrency,
    attemptMs: { look: config.lookAttemptMs },
    log: options.log,
  });
  return new MeteredProvider(inner, {
    name: 'anthropic',
    ledger: await Ledger.open(config.ledgerFile),
    capUsd: spendCapUsd,
    price,
    usdInr: config.usdInr,
    now: options.now,
  });
}
