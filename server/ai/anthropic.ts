import Anthropic from '@anthropic-ai/sdk';
import type { ModelOutcome, Usage } from '../../shared/api.js';
import { LOOK_SYSTEM, lookLine } from '../prompts.js';
import { Gate } from './gate.js';
import { ATTEMPT_MS, type CallKind, type CallLog, type CallPurpose, type DocumentTask, type LookItem, type ModelCall, ModelCallError, type ModelReply, type Provider, type TextTask, type TokenBound } from './provider.js';
import { FINDINGS_SCHEMA, type Schema, toAnthropic } from './schemas.js';
import { imageTokens, textTokenBound } from './tokens.js';

/** The part of the SDK's client this provider uses, so a test can stand in for it. */
export interface ClaudeClient {
  messages: {
    create(body: Anthropic.MessageCreateParamsNonStreaming, options?: { signal?: AbortSignal; timeout?: number }): Promise<Anthropic.Message>;
    countTokens(body: Anthropic.MessageCountTokensParams, options?: { signal?: AbortSignal }): Promise<{ input_tokens: number }>;
  };
}

export type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max';

export interface AnthropicOptions {
  /** How much the model may think before answering. Sent as output_config.effort. */
  effort?: Effort;
  /** Most model calls in flight at once. */
  concurrency?: number;
  /** Longest one call may take, per kind of call. */
  attemptMs?: Partial<Record<CallKind, number>>;
  log?: (event: CallLog) => void;
  /** For tests: anything with the SDK's `messages.create` and `messages.countTokens`. */
  client?: ClaudeClient;
}

/** The most tokens one answer may have, per kind of call. Thinking counts toward it. */
export const MAX_TOKENS: Record<CallKind, number> = { look: 8000, text: 4000, read: 8000 };

type Content = Anthropic.MessageParam['content'];
type Block = Exclude<Content, string>[number];
type ImageType = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';

const IMAGE_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

function isImageType(type: string): type is ImageType {
  return IMAGE_TYPES.includes(type);
}

/** The block that carries a file: a PDF as a document, a picture as an image. */
function fileBlock(file: { mimeType: string; data: Buffer }): Block {
  const data = file.data.toString('base64');
  if (file.mimeType === 'application/pdf') return { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data } };
  if (isImageType(file.mimeType)) return { type: 'image', source: { type: 'base64', media_type: file.mimeType, data } };
  throw new ModelCallError('invalid', 'The model did not accept the request.');
}

/** What a call sends, before the model, the size and the effort are added. */
interface Prepared {
  kind: CallKind;
  system: string;
  content: Block[];
  schema: Schema;
  /** Every picture the call carries. */
  pictures: Buffer[];
  /** A PDF, whose tokens no rule gives. */
  hasPdf: boolean;
}

const seconds = (ms: number): number => Math.round(ms / 100) / 10;

/** The retry-after header when it is a number of seconds. */
function retryAfterOf(headers: Headers | undefined): number | undefined {
  const value = headers?.get('retry-after')?.trim();
  if (!value) return undefined;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

function usageOf(response: Anthropic.Message): Usage {
  const u = response.usage;
  const read = u.cache_read_input_tokens ?? 0;
  const write = u.cache_creation_input_tokens ?? 0;
  return {
    calls: 1,
    inputTokens: u.input_tokens + read + write,
    outputTokens: u.output_tokens,
    cacheReadTokens: read,
    cacheWriteTokens: write,
    thinkingTokens: u.output_tokens_details?.thinking_tokens ?? 0,
  };
}

/**
 * The typed failure of an error from the SDK, most specific first. A ModelCallError stays as it is;
 * an error that is not the SDK's and is not an abort is returned as undefined, to be thrown as it is.
 */
function failureOfError(err: unknown, startedAt: number, signals: AbortSignal[]): ModelCallError | undefined {
  if (err instanceof ModelCallError) return err;
  const elapsed = (): number => seconds(Date.now() - startedAt);
  const status = err instanceof Anthropic.APIError ? err.status : undefined;
  const detail = status === undefined ? {} : { status };
  if (err instanceof Anthropic.APIUserAbortError || err instanceof Anthropic.APIConnectionTimeoutError || signals.some((s) => s.aborted)) {
    return new ModelCallError('timeout', 'The model did not answer in time.', { seconds: elapsed() });
  }
  if (!(err instanceof Anthropic.APIError)) return undefined;
  if (err.errorCode === 'enforced_spend_limit_reached' || err instanceof Anthropic.PaymentRequiredError || err.type === 'billing_error') {
    return new ModelCallError('billing', 'The model account cannot be charged.', detail);
  }
  if (err instanceof Anthropic.RateLimitError) {
    const retryAfterSeconds = retryAfterOf(err.headers);
    return new ModelCallError('busy', 'The model is busy (429).', retryAfterSeconds === undefined ? detail : { ...detail, retryAfterSeconds });
  }
  if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
    return new ModelCallError('auth', 'The model key was not accepted.', detail);
  }
  if (err instanceof Anthropic.GatewayTimeoutError || err instanceof Anthropic.RequestTimeoutError) {
    return new ModelCallError('timeout', 'The model did not answer in time.', { ...detail, seconds: elapsed() });
  }
  if (err instanceof Anthropic.InternalServerError) return new ModelCallError('busy', `The model is busy (${err.status}).`, detail);
  if (err instanceof Anthropic.APIConnectionError) return new ModelCallError('busy', 'The model could not be reached.', detail);
  return new ModelCallError('invalid', 'The model did not accept the request.', detail);
}

export class AnthropicProvider implements Provider {
  readonly mode = 'live' as const;
  private readonly client: ClaudeClient;
  private readonly gate: Gate;
  private readonly effort: Effort;
  private readonly attemptMs: Record<CallKind, number>;
  private readonly log: (event: CallLog) => void;

  constructor(
    apiKey: string,
    readonly model: string,
    options: AnthropicOptions = {},
  ) {
    if (options.client) this.client = options.client;
    else {
      const sdk = new Anthropic({ apiKey });
      this.client = { messages: { create: (b, o) => sdk.messages.create(b, o), countTokens: (b, o) => sdk.messages.countTokens(b, o) } };
    }
    this.effort = options.effort ?? 'low';
    this.gate = new Gate(options.concurrency ?? 8);
    this.attemptMs = { ...ATTEMPT_MS, ...options.attemptMs };
    this.log = options.log ?? (() => undefined);
  }

  /** What a call sends: the instructions, the content and the schema, with the pictures it carries. */
  private prepare(call: ModelCall): Prepared {
    if (call.kind === 'look') {
      const content: Block[] = [{ type: 'text', text: `Elements to judge: ${call.items.length}.` }];
      for (const item of call.items) {
        content.push({ type: 'text', text: lookLine(item.target) });
        content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: item.strip.toString('base64') } });
      }
      return { kind: 'look', system: LOOK_SYSTEM, content, schema: FINDINGS_SCHEMA, pictures: call.items.map((i) => i.strip), hasPdf: false };
    }
    if (call.kind === 'text') {
      return { kind: 'text', system: call.task.system, content: [{ type: 'text', text: call.task.user }], schema: call.task.schema, pictures: [], hasPdf: false };
    }
    const { task } = call;
    const content: Block[] = [fileBlock(task.file), { type: 'text', text: task.user }];
    const hasPdf = task.file.mimeType === 'application/pdf';
    return { kind: 'read', system: task.system, content, schema: task.schema, pictures: hasPdf ? [] : [task.file.data], hasPdf };
  }

  /**
   * The request. No temperature, thinking, tools or tool choice: these models answer with adaptive
   * thinking, depth comes from the effort, and the answer's shape comes from the schema. The marker on
   * the instructions caches them when they are long enough (512 tokens) and does nothing when not.
   */
  private parts(p: Prepared) {
    return {
      model: this.model,
      system: [{ type: 'text' as const, text: p.system, cache_control: { type: 'ephemeral' as const } }],
      messages: [{ role: 'user' as const, content: p.content }],
      output_config: { effort: this.effort, format: { type: 'json_schema' as const, schema: toAnthropic(p.schema) } },
    };
  }

  private body(p: Prepared): Anthropic.MessageCreateParamsNonStreaming {
    return { ...this.parts(p), max_tokens: MAX_TOKENS[p.kind] };
  }

  private generate(call: ModelCall, signal: AbortSignal): Promise<ModelReply> {
    const prepared = this.prepare(call);
    const { kind } = prepared;
    const body = this.body(prepared);
    return this.gate.run(async () => {
      const started = Date.now();
      const limit = AbortSignal.timeout(this.attemptMs[kind]);
      const logged = (outcome: 'ok' | ModelOutcome | 'error', model: string, status?: number): void => {
        this.log(status === undefined ? { kind, model, ms: Date.now() - started, outcome } : { kind, model, ms: Date.now() - started, outcome, status });
      };
      try {
        const response = await this.client.messages.create(body, { signal: AbortSignal.any([signal, limit]), timeout: this.attemptMs[kind] });
        const usage = usageOf(response);
        if (response.stop_reason === 'refusal') {
          throw new ModelCallError('refused', 'The model declined to answer.', { category: response.stop_details?.category ?? null, usage });
        }
        const incomplete = (): ModelCallError => new ModelCallError('incomplete', 'The model’s answer was cut short.', { usage });
        if (response.stop_reason === 'max_tokens') throw incomplete();
        // Thinking blocks come first; the answer is the first block of text.
        const block = response.content.find((b): b is Anthropic.TextBlock => b.type === 'text');
        if (!block) throw incomplete();
        let raw: unknown;
        try {
          raw = JSON.parse(block.text);
        } catch {
          throw incomplete();
        }
        logged('ok', response.model);
        return { raw, usage, model: response.model };
      } catch (err) {
        const failure = failureOfError(err, started, [signal, limit]);
        if (!failure) {
          logged('error', this.model);
          throw err;
        }
        logged(failure.outcome, this.model, failure.detail.status);
        throw failure;
      }
    });
  }

  look(items: LookItem[], signal: AbortSignal, _purpose?: CallPurpose) {
    return this.generate({ kind: 'look', items }, signal);
  }

  text(task: TextTask, signal: AbortSignal) {
    return this.generate({ kind: 'text', task }, signal);
  }

  async read(task: DocumentTask, signal: AbortSignal) {
    return this.generate({ kind: 'read', task }, signal);
  }

  /** The input tokens of a call, counted by the API. No size for the answer is sent. */
  async countInput(call: ModelCall, signal: AbortSignal): Promise<number> {
    const started = Date.now();
    const { model, system, messages, output_config } = this.parts(this.prepare(call));
    try {
      const counted = await this.client.messages.countTokens({ model, system, messages, output_config }, { signal });
      return counted.input_tokens;
    } catch (err) {
      const failure = failureOfError(err, started, [signal]);
      throw failure ?? err;
    }
  }

  /** The most a call can use: the whole answer, and a ceiling for the input. */
  async bound(call: ModelCall, signal: AbortSignal): Promise<TokenBound> {
    const prepared = this.prepare(call);
    const outputTokens = MAX_TOKENS[prepared.kind];
    // For a PDF no rule gives the tokens; the API counts them.
    if (prepared.hasPdf) return { inputTokens: await this.countInput(call, signal), outputTokens };
    const texts = prepared.content.flatMap((b) => (b.type === 'text' ? [b.text] : []));
    let inputTokens = textTokenBound(prepared.system, ...texts, JSON.stringify(toAnthropic(prepared.schema)));
    for (const picture of prepared.pictures) inputTokens += await imageTokens(picture);
    return { inputTokens, outputTokens };
  }
}
