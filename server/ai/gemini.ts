import { ApiError, GoogleGenAI } from '@google/genai';
import type { Usage } from '../../shared/api.js';
import { LOOK_SYSTEM, lookLine } from '../prompts.js';
import { Gate } from './gate.js';
import { ATTEMPT_MS, type CallLog, type CallPurpose, type DocumentTask, type LookItem, ModelCallError, type ModelReply, type Provider, ProviderBusyError, type TextTask } from './provider.js';
import { FINDINGS_SCHEMA, type Schema, toGemini } from './schemas.js';

export type { CallLog };

/** Statuses worth trying the next model for: busy, overloaded, or timed out upstream. */
const RETRY_STATUS = new Set([408, 429, 500, 503, 504]);

/**
 * The typed failure of a client error that is not worth another model: a refused key, a billing stop,
 * any other 4xx. The sentences are the Claude provider's. Other statuses stay as they are.
 */
function failureOfApiError(err: ApiError): ModelCallError | undefined {
  const detail = { status: err.status };
  if (err.status === 401 || err.status === 403 || (err.status === 400 && /API_KEY_INVALID|API key not valid/i.test(err.message))) {
    return new ModelCallError('auth', 'The model key was not accepted.', detail);
  }
  if (err.status === 402) return new ModelCallError('billing', 'The model account cannot be charged.', detail);
  if (err.status >= 400 && err.status < 500) return new ModelCallError('invalid', 'The model did not accept the request.', detail);
  return undefined;
}

type Part = { text: string } | { inlineData: { mimeType: string; data: string } };

function imagePart(image: Buffer): Part {
  return { inlineData: { mimeType: 'image/jpeg', data: image.toString('base64') } };
}

/** JSON from a model reply, tolerating a stray code fence. Undefined when it is not JSON. */
export function parseJson(text: string | undefined): unknown {
  if (!text) return undefined;
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    return JSON.parse(trimmed);
  } catch {
    return undefined;
  }
}

export type Thinking = 'off' | 'low' | 'medium' | 'high';

export interface GeminiOptions {
  /** How much the model may reason before answering. Low keeps a check fast and cheap. */
  thinking?: Thinking;
  /** Most model calls in flight at once, so a check's close-ups do not trip a rate limit. */
  concurrency?: number;
  /** Longest one attempt may take before the next model is tried, per kind of call. */
  attemptMs?: Partial<Record<CallLog['kind'], number>>;
  log?: (event: CallLog) => void;
  /** For tests: anything with the SDK's `models.generateContent`. */
  client?: Pick<GoogleGenAI, 'models'>;
}

export class GeminiProvider implements Provider {
  readonly mode = 'live' as const;
  readonly model: string;
  private readonly client: Pick<GoogleGenAI, 'models'>;
  private readonly gate: Gate;
  private readonly thinking: Thinking;
  private readonly attemptMs: Record<CallLog['kind'], number>;
  private readonly log: (event: CallLog) => void;
  /** Models that refused the thinking setting; they are called without it from then on. */
  private readonly plain = new Set<string>();

  constructor(
    apiKey: string,
    private readonly models: string[],
    options: GeminiOptions = {},
  ) {
    this.client = options.client ?? new GoogleGenAI({ apiKey });
    this.model = models[0] ?? 'unknown';
    this.gate = new Gate(options.concurrency ?? 8);
    this.thinking = options.thinking ?? 'low';
    this.attemptMs = { ...ATTEMPT_MS, ...options.attemptMs };
    this.log = options.log ?? (() => undefined);
  }

  private async attempt(model: string, system: string, parts: Part[], schema: Schema, signal: AbortSignal): Promise<ModelReply> {
    const withThinking = this.thinking !== 'off' && !this.plain.has(model);
    try {
      const response = await this.client.models.generateContent({
        model,
        contents: [{ role: 'user', parts }],
        config: {
          systemInstruction: system,
          responseMimeType: 'application/json',
          responseSchema: toGemini(schema) as never,
          temperature: 0,
          abortSignal: signal,
          ...(withThinking ? { thinkingConfig: { thinkingLevel: this.thinking.toUpperCase() as never } } : {}),
        },
      });
      const meta = response.usageMetadata;
      const usage: Usage = {
        calls: 1,
        inputTokens: meta?.promptTokenCount ?? 0,
        // Thinking tokens are billed as output.
        outputTokens: (meta?.candidatesTokenCount ?? 0) + (meta?.thoughtsTokenCount ?? 0),
        thinkingTokens: meta?.thoughtsTokenCount ?? 0,
      };
      return { raw: parseJson(response.text), usage, model };
    } catch (err) {
      // Some models do not take a thinking level. Ask again without one, and remember.
      if (withThinking && err instanceof ApiError && err.status === 400 && /thinking/i.test(err.message)) {
        this.plain.add(model);
        return this.attempt(model, system, parts, schema, signal);
      }
      throw err;
    }
  }

  private generate(kind: CallLog['kind'], system: string, parts: Part[], schema: Schema, budget: AbortSignal): Promise<ModelReply> {
    return this.gate.run(async () => {
      const began = Date.now();
      let last: unknown;
      for (const model of this.models) {
        if (budget.aborted) break;
        const started = Date.now();
        const timeout = AbortSignal.timeout(this.attemptMs[kind]);
        try {
          const reply = await this.attempt(model, system, parts, schema, AbortSignal.any([budget, timeout]));
          this.log({ kind, model, ms: Date.now() - started, outcome: 'ok' });
          return reply;
        } catch (err) {
          last = err;
          const ms = Date.now() - started;
          if (budget.aborted) {
            this.log({ kind, model, ms, outcome: 'timeout' });
            break;
          }
          if (timeout.aborted) {
            // This model is hanging. The next one gets its own full attempt.
            this.log({ kind, model, ms, outcome: 'timeout' });
            continue;
          }
          if (err instanceof ApiError && RETRY_STATUS.has(err.status)) {
            this.log({ kind, model, ms, outcome: 'busy', status: err.status });
            continue;
          }
          const failure = err instanceof ApiError ? failureOfApiError(err) : undefined;
          this.log({ kind, model, ms, outcome: failure?.outcome ?? 'error', ...(err instanceof ApiError ? { status: err.status } : {}) });
          throw failure ?? err;
        }
      }
      if (last instanceof ApiError) throw new ProviderBusyError(`The model is busy (${last.status}).`);
      throw new ModelCallError('timeout', 'The model did not answer in time.', { seconds: Math.round((Date.now() - began) / 100) / 10 });
    });
  }

  look(items: LookItem[], signal: AbortSignal, _purpose?: CallPurpose) {
    const parts: Part[] = [{ text: `Elements to judge: ${items.length}.` }];
    for (const item of items) parts.push({ text: lookLine(item.target) }, imagePart(item.strip));
    return this.generate('look', LOOK_SYSTEM, parts, FINDINGS_SCHEMA, signal);
  }

  text(task: TextTask, signal: AbortSignal) {
    return this.generate('text', task.system, [{ text: task.user }], task.schema, signal);
  }

  read(task: DocumentTask, signal: AbortSignal) {
    const file: Part = { inlineData: { mimeType: task.file.mimeType, data: task.file.data.toString('base64') } };
    return this.generate('read', task.system, [{ text: task.user }, file], task.schema, signal);
  }
}
