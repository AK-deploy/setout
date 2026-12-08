import { ApiError, GoogleGenAI, Type } from '@google/genai';
import type { Usage } from '../../shared/api.js';
import { DIRECTIONS, MODEL_STATUSES } from '../../shared/findings.js';
import { LOOK_SYSTEM, lookLine } from '../prompts.js';
import { type DocumentTask, type LookItem, type ModelReply, type Provider, ProviderBusyError, type TextTask } from './provider.js';

const FINDING_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    mark: { type: Type.INTEGER },
    design_shows: { type: Type.STRING },
    site_shows: { type: Type.STRING },
    status: { type: Type.STRING, enum: [...MODEL_STATUSES] },
    confidence: { type: Type.NUMBER },
    offset_cm: { type: Type.NUMBER },
    direction: { type: Type.STRING, enum: [...DIRECTIONS] },
  },
  required: ['mark', 'design_shows', 'site_shows', 'status', 'confidence'],
  propertyOrdering: ['mark', 'design_shows', 'site_shows', 'status', 'confidence', 'offset_cm', 'direction'],
};

const FINDINGS_SCHEMA = {
  type: Type.OBJECT,
  properties: { findings: { type: Type.ARRAY, items: FINDING_SCHEMA } },
  required: ['findings'],
};

/** Statuses worth trying the next model for: busy, overloaded, or timed out upstream. */
const RETRY_STATUS = new Set([408, 429, 500, 503, 504]);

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

export interface CallLog {
  kind: 'look' | 'text' | 'read';
  model: string;
  ms: number;
  outcome: 'ok' | 'busy' | 'timeout' | 'error';
  status?: number;
}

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

const ATTEMPT_MS: Record<CallLog['kind'], number> = { look: 30_000, text: 25_000, read: 50_000 };

/** Lets a fixed number of tasks run at once; the rest wait their turn. */
class Gate {
  private free: number;
  private readonly waiting: (() => void)[] = [];

  constructor(size: number) {
    this.free = Math.max(1, size);
  }

  async run<T>(task: () => Promise<T>): Promise<T> {
    if (this.free > 0) this.free--;
    else await new Promise<void>((resolve) => this.waiting.push(resolve));
    try {
      return await task();
    } finally {
      const next = this.waiting.shift();
      if (next) next();
      else this.free++;
    }
  }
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

  private async attempt(model: string, system: string, parts: Part[], schema: unknown, signal: AbortSignal): Promise<ModelReply> {
    const withThinking = this.thinking !== 'off' && !this.plain.has(model);
    try {
      const response = await this.client.models.generateContent({
        model,
        contents: [{ role: 'user', parts }],
        config: {
          systemInstruction: system,
          responseMimeType: 'application/json',
          responseSchema: schema as never,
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

  private generate(kind: CallLog['kind'], system: string, parts: Part[], schema: unknown, budget: AbortSignal): Promise<ModelReply> {
    return this.gate.run(async () => {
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
          this.log({ kind, model, ms, outcome: 'error', ...(err instanceof ApiError ? { status: err.status } : {}) });
          throw err;
        }
      }
      if (last instanceof ApiError) throw new ProviderBusyError(`The model is busy (${last.status}).`);
      throw new ProviderBusyError('The model did not answer in time.');
    });
  }

  look(items: LookItem[], signal: AbortSignal) {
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

export const TEXT_SCHEMAS = {
  issue: {
    type: Type.OBJECT,
    properties: {
      title: { type: Type.STRING },
      location: { type: Type.STRING },
      description: { type: Type.STRING },
      action: { type: Type.STRING },
    },
    required: ['title', 'location', 'description', 'action'],
  },
  report: {
    type: Type.OBJECT,
    properties: {
      headline: { type: Type.STRING },
      safety: { type: Type.ARRAY, items: { type: Type.STRING } },
      deviations: { type: Type.ARRAY, items: { type: Type.STRING } },
      progress: { type: Type.ARRAY, items: { type: Type.STRING } },
      actions: { type: Type.ARRAY, items: { type: Type.STRING } },
    },
    required: ['headline', 'safety', 'deviations', 'progress', 'actions'],
  },
  drawing: (() => {
    const length = { type: Type.OBJECT, properties: { value: { type: Type.NUMBER }, read_as: { type: Type.STRING }, confidence: { type: Type.NUMBER } }, required: ['value', 'read_as', 'confidence'] };
    const words = { type: Type.OBJECT, properties: { value: { type: Type.STRING }, read_as: { type: Type.STRING }, confidence: { type: Type.NUMBER } }, required: ['value', 'read_as', 'confidence'] };
    const bay = { type: Type.OBJECT, properties: { between: { type: Type.STRING }, value: { type: Type.NUMBER }, read_as: { type: Type.STRING }, confidence: { type: Type.NUMBER } }, required: ['between', 'value', 'read_as', 'confidence'] };
    return {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        units: { type: Type.STRING, enum: ['mm', 'm', 'cm', 'ft-in', 'unknown'] },
        bays_along_numbers: { type: Type.ARRAY, items: bay },
        bays_along_letters: { type: Type.ARRAY, items: bay },
        overall_along_numbers: { ...length, nullable: true },
        overall_along_letters: { ...length, nullable: true },
        storeys: { ...length, nullable: true },
        storey_height: { ...length, nullable: true },
        plinth: { ...length, nullable: true },
        column_width: { ...length, nullable: true },
        column_depth: { ...length, nullable: true },
        beam_width: { ...length, nullable: true },
        beam_depth: { ...length, nullable: true },
        slab_thickness: { ...length, nullable: true },
        concrete_grade: { ...words, nullable: true },
        steel_grade: { ...words, nullable: true },
        column_bars: { ...words, nullable: true },
        could_not_read: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ['title', 'units', 'bays_along_numbers', 'bays_along_letters', 'could_not_read'],
    };
  })(),
  answer: {
    type: Type.OBJECT,
    properties: {
      drawing: (() => {
    const length = { type: Type.OBJECT, properties: { value: { type: Type.NUMBER }, read_as: { type: Type.STRING }, confidence: { type: Type.NUMBER } }, required: ['value', 'read_as', 'confidence'] };
    const words = { type: Type.OBJECT, properties: { value: { type: Type.STRING }, read_as: { type: Type.STRING }, confidence: { type: Type.NUMBER } }, required: ['value', 'read_as', 'confidence'] };
    const bay = { type: Type.OBJECT, properties: { between: { type: Type.STRING }, value: { type: Type.NUMBER }, read_as: { type: Type.STRING }, confidence: { type: Type.NUMBER } }, required: ['between', 'value', 'read_as', 'confidence'] };
    return {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        units: { type: Type.STRING, enum: ['mm', 'm', 'cm', 'ft-in', 'unknown'] },
        bays_along_numbers: { type: Type.ARRAY, items: bay },
        bays_along_letters: { type: Type.ARRAY, items: bay },
        overall_along_numbers: { ...length, nullable: true },
        overall_along_letters: { ...length, nullable: true },
        storeys: { ...length, nullable: true },
        storey_height: { ...length, nullable: true },
        plinth: { ...length, nullable: true },
        column_width: { ...length, nullable: true },
        column_depth: { ...length, nullable: true },
        beam_width: { ...length, nullable: true },
        beam_depth: { ...length, nullable: true },
        slab_thickness: { ...length, nullable: true },
        concrete_grade: { ...words, nullable: true },
        steel_grade: { ...words, nullable: true },
        column_bars: { ...words, nullable: true },
        could_not_read: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ['title', 'units', 'bays_along_numbers', 'bays_along_letters', 'could_not_read'],
    };
  })(),
  answer: { type: Type.STRING },
      cited: { type: Type.ARRAY, items: { type: Type.STRING } },
      unknown: { type: Type.BOOLEAN },
    },
    required: ['answer', 'cited', 'unknown'],
  },
};
