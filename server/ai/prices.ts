import type { Usage } from '../../shared/api.js';
import type { Config } from '../config.js';
import type { TokenBound } from './provider.js';

/** The day the figures below were read. Prices are never fetched at run time. */
export const PRICES_READ_ON = '2026-12-08';

export const PRICES_SOURCE =
  'Claude API reference bundled with Claude Code 2.1.339: shared/models.md and shared/model-migration.md (Migrating to Claude Opus 5.5, Claude Sonnet 5.5, Claude Haiku 5.5)';

/** US dollars per million tokens. */
export interface Rate {
  inPerM: number;
  outPerM: number;
  cacheReadPerM: number;
  cacheWritePerM: number;
}

export interface Price extends Rate {
  /** A dearer card that applies when a prompt is longer than `promptTokens`. */
  above?: Rate & { promptTokens: number };
}

export const PRICES: Record<string, Price> = {
  'claude-opus-5-5': { inPerM: 4, outPerM: 20, cacheReadPerM: 0.2, cacheWritePerM: 5 },
  'claude-sonnet-5-5': { inPerM: 2, outPerM: 10, cacheReadPerM: 0.1, cacheWritePerM: 2.5 },
  // Cache figures are worked from the stated multiples (read 0.1 x input, 5-minute write 1.25 x input).
  'claude-haiku-5-5': {
    inPerM: 0.1,
    outPerM: 0.5,
    cacheReadPerM: 0.01,
    cacheWritePerM: 0.125,
    above: { promptTokens: 100_000, inPerM: 0.5, outPerM: 2.5, cacheReadPerM: 0.05, cacheWritePerM: 0.625 },
  },
};

/** The row for a model, or undefined. There is no default row. */
export function priceOf(model: string): Price | undefined {
  return Object.prototype.hasOwnProperty.call(PRICES, model) ? PRICES[model] : undefined;
}

export function geminiPrice(config: Pick<Config, 'priceInPerM' | 'priceOutPerM'>): Price {
  return { inPerM: config.priceInPerM, outPerM: config.priceOutPerM, cacheReadPerM: config.priceInPerM, cacheWritePerM: config.priceInPerM };
}

/** The dollars one call cost, to six decimals. */
export function callCostUsd(price: Price, usage: Usage): number {
  const read = usage.cacheReadTokens ?? 0;
  const write = usage.cacheWriteTokens ?? 0;
  const plain = usage.inputTokens - read - write;
  const rate: Rate = price.above && usage.inputTokens > price.above.promptTokens ? price.above : price;
  const usd = (plain * rate.inPerM + read * rate.cacheReadPerM + write * rate.cacheWritePerM + usage.outputTokens * rate.outPerM) / 1_000_000;
  return Math.round(usd * 1_000_000) / 1_000_000;
}

/** The most a call can cost: the bound at the plain input and output prices of the dearer rate card. */
export function worstCaseUsd(price: Price, bound: TokenBound): number {
  const inPerM = Math.max(price.inPerM, price.above?.inPerM ?? 0);
  const outPerM = Math.max(price.outPerM, price.above?.outPerM ?? 0);
  return (bound.inputTokens * inPerM + bound.outputTokens * outPerM) / 1_000_000;
}

/** Rupees, to the paisa, at the fixed rate in configuration. */
export function toInr(usd: number, usdInr: number): number {
  return Math.round(usd * usdInr * 100) / 100;
}
