import type { Usage } from '../../shared/api.js';
import type { MarkedElement } from '../../shared/repair.js';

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

export interface TextTask {
  system: string;
  user: string;
  /** A JSON schema in the provider's dialect. */
  schema: unknown;
  /** What the stand-in should answer when no model is available. */
  standin: unknown;
}

/** A document for the model to read: a picture or a PDF, with the question. */
export interface DocumentTask extends TextTask {
  file: { mimeType: string; data: Buffer };
}

/** The one seam between our code and a vision model. */
export interface Provider {
  readonly mode: 'live' | 'standin';
  readonly model: string;
  /** Judge each element on its own strip. */
  look(items: LookItem[], signal: AbortSignal): Promise<ModelReply>;
  /** A text-only task that must answer in JSON. */
  text(task: TextTask, signal: AbortSignal): Promise<ModelReply>;
  /** Read a picture or a PDF and answer in JSON. */
  read(task: DocumentTask, signal: AbortSignal): Promise<ModelReply>;
}

export const NO_USAGE: Usage = { calls: 0, inputTokens: 0, outputTokens: 0 };

export function addUsage(a: Usage, b: Usage): Usage {
  return { calls: a.calls + b.calls, inputTokens: a.inputTokens + b.inputTokens, outputTokens: a.outputTokens + b.outputTokens };
}

export class ProviderBusyError extends Error {}
