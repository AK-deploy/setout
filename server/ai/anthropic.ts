import Anthropic from '@anthropic-ai/sdk';
import type { Usage } from '../../shared/api.js';
import { LOOK_SYSTEM, lookLine } from '../prompts.js';
import { Gate } from './gate.js';
import { ATTEMPT_MS, type CallKind, type CallLog, type CallPurpose, type DocumentTask, type LookItem, ModelCallError, type ModelReply, type Provider, type TextTask } from './provider.js';
import { FINDINGS_SCHEMA, type Schema, toAnthropic } from './schemas.js';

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

  /**
   * The request. No temperature, thinking, tools or tool choice: these models answer with adaptive
   * thinking, depth comes from the effort, and the answer's shape comes from the schema. The marker on
   * the instructions caches them when they are long enough (512 tokens) and does nothing when not.
   */
  private body(kind: CallKind, system: string, content: Content, schema: Schema): Anthropic.MessageCreateParamsNonStreaming {
    return {
      model: this.model,
      max_tokens: MAX_TOKENS[kind],
      system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content }],
      output_config: { effort: this.effort, format: { type: 'json_schema', schema: toAnthropic(schema) } },
    };
  }

  private generate(kind: CallKind, body: Anthropic.MessageCreateParamsNonStreaming, signal: AbortSignal): Promise<ModelReply> {
    return this.gate.run(async () => {
      const started = Date.now();
      const limit = AbortSignal.timeout(this.attemptMs[kind]);
      const response = await this.client.messages.create(body, { signal: AbortSignal.any([signal, limit]), timeout: this.attemptMs[kind] });
      // Thinking blocks come first; the answer is the first block of text.
      const block = response.content.find((b): b is Anthropic.TextBlock => b.type === 'text');
      const raw: unknown = JSON.parse(block?.text ?? '');
      const u = response.usage;
      const read = u.cache_read_input_tokens ?? 0;
      const write = u.cache_creation_input_tokens ?? 0;
      const usage: Usage = {
        calls: 1,
        inputTokens: u.input_tokens + read + write,
        outputTokens: u.output_tokens,
        cacheReadTokens: read,
        cacheWriteTokens: write,
        thinkingTokens: u.output_tokens_details?.thinking_tokens ?? 0,
      };
      this.log({ kind, model: response.model, ms: Date.now() - started, outcome: 'ok' });
      return { raw, usage, model: response.model };
    });
  }

  look(items: LookItem[], signal: AbortSignal, _purpose?: CallPurpose) {
    const content: Block[] = [{ type: 'text', text: `Elements to judge: ${items.length}.` }];
    for (const item of items) {
      content.push({ type: 'text', text: lookLine(item.target) });
      content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: item.strip.toString('base64') } });
    }
    return this.generate('look', this.body('look', LOOK_SYSTEM, content, FINDINGS_SCHEMA), signal);
  }

  text(task: TextTask, signal: AbortSignal) {
    return this.generate('text', this.body('text', task.system, [{ type: 'text', text: task.user }], task.schema), signal);
  }

  async read(task: DocumentTask, signal: AbortSignal) {
    const content: Block[] = [fileBlock(task.file), { type: 'text', text: task.user }];
    return this.generate('read', this.body('read', task.system, content, task.schema), signal);
  }
}
