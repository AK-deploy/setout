import type { ModelFailure, ModelOutcome, Usage } from '../../shared/api.js';
import type { MarkedElement } from '../../shared/repair.js';
import type { Schema } from './schemas.js';

/** One element to judge, with its comparison strip (site, design with outline, site with outline). */
export interface LookItem {
  target: MarkedElement;
  strip: Buffer;
}

export interface ModelReply {
  /** Parsed JSON as the model gave it. Untrusted. */
  raw: unknown;
  usage: Usage;
  model: string;
}

export type CallKind = 'look' | 'text' | 'read';

export const CALL_PURPOSES = ['first_look', 'second_look', 'drawing_read', 'plate_read', 'issue_draft', 'day_report', 'question', 'smoke'] as const;
export type CallPurpose = (typeof CALL_PURPOSES)[number];

/** Longest one attempt may take before the next is tried, per kind of call. */
export const ATTEMPT_MS: Record<CallKind, number> = { look: 30_000, text: 25_000, read: 50_000 };

export type ModelCall = { kind: 'look'; items: LookItem[] } | { kind: 'text'; task: TextTask } | { kind: 'read'; task: DocumentTask };

/** An upper bound on the tokens of a call, worked out before it is made. */
export interface TokenBound {
  inputTokens: number;
  outputTokens: number;
}

export interface Spend {
  capUsd: number;
  spentUsd: number;
  leftUsd: number;
  reached: boolean;
}

export interface CallLog {
  kind: CallKind;
  model: string;
  ms: number;
  outcome: 'ok' | 'error' | ModelOutcome;
  status?: number;
}

export interface TextTask {
  system: string;
  user: string;
  /** The shape of the answer, in the neutral form of schemas.ts */
  schema: Schema;
  /** What the stand-in should answer when no model is available. */
  standin?: unknown;
  purpose?: CallPurpose;
}

/** A document for the model to read: a picture or a PDF, with the question. */
export interface DocumentTask extends TextTask {
  purpose?: CallPurpose;
  file: { mimeType: string; data: Buffer };
}

/** The one seam between our code and a vision model. */
export interface Provider {
  readonly mode: 'live' | 'standin';
  readonly model: string;
  /** Judge each element on its own strip. */
  look(items: LookItem[], signal: AbortSignal, purpose?: CallPurpose): Promise<ModelReply>;
  /** A text-only task that must answer in JSON. */
  text(task: TextTask, signal: AbortSignal): Promise<ModelReply>;
  /** Read a picture or a PDF and answer in JSON. */
  read(task: DocumentTask, signal: AbortSignal): Promise<ModelReply>;
  /** The most tokens a call could use, counted before it is made. */
  bound?(call: ModelCall, signal: AbortSignal): Promise<TokenBound>;
  /** What the spending cap has used and what is left. */
  spend?(): Spend;
}

export const NO_USAGE: Usage = { calls: 0, inputTokens: 0, outputTokens: 0 };

function sumOptional(a: number | undefined, b: number | undefined): number | undefined {
  return a === undefined && b === undefined ? undefined : (a ?? 0) + (b ?? 0);
}

export function addUsage(a: Usage, b: Usage): Usage {
  const result: Usage = { calls: a.calls + b.calls, inputTokens: a.inputTokens + b.inputTokens, outputTokens: a.outputTokens + b.outputTokens };
  const cacheReadTokens = sumOptional(a.cacheReadTokens, b.cacheReadTokens);
  const cacheWriteTokens = sumOptional(a.cacheWriteTokens, b.cacheWriteTokens);
  const thinkingTokens = sumOptional(a.thinkingTokens, b.thinkingTokens);
  const costUsd = sumOptional(a.costUsd, b.costUsd);
  if (cacheReadTokens !== undefined) result.cacheReadTokens = cacheReadTokens;
  if (cacheWriteTokens !== undefined) result.cacheWriteTokens = cacheWriteTokens;
  if (thinkingTokens !== undefined) result.thinkingTokens = thinkingTokens;
  if (costUsd !== undefined) result.costUsd = costUsd;
  return result;
}

export interface ModelCallDetail {
  seconds?: number;
  category?: string | null;
  spentUsd?: number;
  capUsd?: number;
  retryAfterSeconds?: number;
  status?: number;
  usage?: Usage;
}

/** A model call that gave no answer, with a type the server, the tools and the screens can read. */
export class ModelCallError extends Error {
  constructor(
    readonly outcome: ModelOutcome,
    message: string,
    readonly detail: ModelCallDetail = {},
  ) {
    super(message);
  }
}

export class ProviderBusyError extends ModelCallError {
  constructor(message: string, detail: ModelCallDetail = {}) {
    super('busy', message, detail);
  }
}

/** The typed failure of an error, or undefined when it is not a model call failure. */
export function failureOf(err: unknown): ModelFailure | undefined {
  if (!(err instanceof ModelCallError)) return undefined;
  const failure: ModelFailure = { outcome: err.outcome, message: err.message };
  const { seconds, category, spentUsd, capUsd, retryAfterSeconds } = err.detail;
  if (seconds !== undefined) failure.seconds = seconds;
  if (category !== undefined) failure.category = category;
  if (spentUsd !== undefined) failure.spentUsd = spentUsd;
  if (capUsd !== undefined) failure.capUsd = capUsd;
  if (retryAfterSeconds !== undefined) failure.retryAfterSeconds = retryAfterSeconds;
  return failure;
}
