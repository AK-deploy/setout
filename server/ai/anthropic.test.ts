import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';
import type { Mark } from '../../shared/api.js';
import { demoProject } from '../../shared/demo.js';
import type { MarkedElement } from '../../shared/repair.js';
import { LOOK_SYSTEM, lookLine } from '../prompts.js';
import { jpeg } from '../testing.js';
import { AnthropicProvider, type AnthropicOptions, type ClaudeClient, MAX_TOKENS } from './anthropic.js';
import { type CallLog, failureOf, ModelCallError } from './provider.js';
import { FINDINGS_SCHEMA, toAnthropic } from './schemas.js';
import { textTokenBound } from './tokens.js';

type Options = { signal?: AbortSignal; timeout?: number };

const project = demoProject();
const target = (n: number, id: string): MarkedElement => {
  const element = project.elements.find((e) => e.id === id);
  if (!element) throw new Error(id);
  const mark: Mark = { n, elementId: id, box: [0.4, 0.4, 0.5, 0.6], area: 0.02, hull: [[0.4, 0.4], [0.5, 0.4], [0.5, 0.6], [0.4, 0.6]] };
  return { mark, element };
};

function message(content: Anthropic.Message['content'], usage: Partial<Anthropic.Usage> = {}): Anthropic.Message {
  return {
    id: 'msg_test',
    type: 'message',
    role: 'assistant',
    model: 'claude-test-answered',
    content,
    stop_reason: 'end_turn',
    stop_sequence: null,
    usage: { input_tokens: 100, output_tokens: 20, ...usage },
  } as unknown as Anthropic.Message;
}

const answer = (text = '{"findings":[]}', usage: Partial<Anthropic.Usage> = {}) => message([{ type: 'text', text, citations: null }] as never, usage);

function provider(
  options: AnthropicOptions = {},
  handler: (body: Anthropic.MessageCreateParamsNonStreaming, opts?: Options) => Promise<Anthropic.Message> = async () => answer(),
  counted = 0,
) {
  const calls: { body: Anthropic.MessageCreateParamsNonStreaming; options?: Options }[] = [];
  const counts: { body: Anthropic.MessageCountTokensParams; options?: { signal?: AbortSignal } }[] = [];
  const client: ClaudeClient = {
    messages: {
      create: async (body, opts) => {
        calls.push({ body, options: opts });
        return handler(body, opts);
      },
      countTokens: async (body, opts) => {
        counts.push({ body, options: opts });
        return { input_tokens: counted };
      },
    },
  };
  const p = new AnthropicProvider('key', 'claude-test', { client, ...options });
  return { p, calls, counts };
}

const task = { system: 'Judge the work.', user: 'Question?', schema: { type: 'object' as const, properties: {}, required: [] }, standin: {} };
const live = () => AbortSignal.timeout(5000);

describe('AnthropicProvider requests', () => {
  it('sends the model, the size, the effort and the schema, and nothing else about how to think', async () => {
    const { p, calls } = provider();
    await p.text(task, live());
    const body = calls[0]?.body as unknown as Record<string, unknown> & { output_config: { effort: string; format: { type: string; schema: { additionalProperties: unknown } } } };
    expect(body.model).toBe('claude-test');
    expect(body.max_tokens).toBe(4000);
    expect(MAX_TOKENS).toEqual({ look: 8000, text: 4000, read: 8000 });
    expect(body.output_config.effort).toBe('low');
    expect(body.output_config.format.type).toBe('json_schema');
    expect(body.output_config.format.schema.additionalProperties).toBe(false);
    for (const key of ['temperature', 'top_p', 'top_k', 'thinking', 'tools', 'tool_choice']) expect(body).not.toHaveProperty(key);
  });

  it('sends the effort it was given', async () => {
    const { p, calls } = provider({ effort: 'medium' });
    await p.text(task, live());
    expect(calls[0]?.body.output_config?.effort).toBe('medium');
  });

  it('sends the instructions as one text block that may be cached', async () => {
    const { p, calls } = provider();
    await p.text(task, live());
    expect(calls[0]?.body.system).toEqual([{ type: 'text', text: 'Judge the work.', cache_control: { type: 'ephemeral' } }]);
    expect(calls[0]?.body.messages).toEqual([{ role: 'user', content: [{ type: 'text', text: 'Question?' }] }]);
  });

  it('sends a look as one request: a count, then each line with its strip', async () => {
    const { p, calls } = provider();
    const items = [
      { target: target(1, 'COL-S0-C2'), strip: Buffer.from([1, 2, 3, 250]) },
      { target: target(2, 'BM-S1-C2-C3'), strip: Buffer.from([9, 8, 7]) },
    ];
    await p.look(items, live());
    expect(calls).toHaveLength(1);
    const body = calls[0]?.body;
    expect(body?.system).toEqual([{ type: 'text', text: LOOK_SYSTEM, cache_control: { type: 'ephemeral' } }]);
    const content = (body?.messages[0]?.content ?? []) as { type: string; text?: string; source?: { type: string; media_type: string; data: string } }[];
    expect(content.map((b) => b.type)).toEqual(['text', 'text', 'image', 'text', 'image']);
    expect(content[0]?.text).toBe('Elements to judge: 2.');
    expect(content[1]?.text).toBe(lookLine(items[0]!.target));
    expect(content[3]?.text).toBe(lookLine(items[1]!.target));
    for (const [i, item] of [[2, items[0]!], [4, items[1]!]] as const) {
      const source = content[i]?.source;
      expect(source?.type).toBe('base64');
      expect(source?.media_type).toBe('image/jpeg');
      expect(Buffer.from(source?.data ?? '', 'base64').equals(item.strip)).toBe(true);
    }
  });

  it('sends a PDF as a document before the question', async () => {
    const { p, calls } = provider();
    const data = Buffer.from('%PDF-1.4 test');
    await p.read({ ...task, file: { mimeType: 'application/pdf', data } }, live());
    const content = calls[0]?.body.messages[0]?.content as { type: string; source?: { media_type: string; data: string } }[];
    expect(content.map((b) => b.type)).toEqual(['document', 'text']);
    expect(content[0]?.source?.media_type).toBe('application/pdf');
    expect(Buffer.from(content[0]?.source?.data ?? '', 'base64').equals(data)).toBe(true);
  });

  it('sends a picture as an image before the question', async () => {
    const { p, calls } = provider();
    await p.read({ ...task, file: { mimeType: 'image/jpeg', data: Buffer.from([1, 2]) } }, live());
    const content = calls[0]?.body.messages[0]?.content as { type: string; source?: { media_type: string } }[];
    expect(content.map((b) => b.type)).toEqual(['image', 'text']);
    expect(content[0]?.source?.media_type).toBe('image/jpeg');
  });

  it('refuses a file type it cannot send before anything is sent', async () => {
    const { p, calls } = provider();
    const err = await p.read({ ...task, file: { mimeType: 'text/plain', data: Buffer.from('x') } }, live()).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ModelCallError);
    expect((err as ModelCallError).outcome).toBe('invalid');
    expect(calls).toHaveLength(0);
  });

  it('gives each call a signal and a time limit for its kind', async () => {
    const { p, calls } = provider({ attemptMs: { text: 1234 } });
    await p.text(task, live());
    expect(calls[0]?.options?.timeout).toBe(1234);
    expect(calls[0]?.options?.signal).toBeInstanceOf(AbortSignal);
  });
});

describe('AnthropicProvider answers', () => {
  it('skips thinking blocks and reads the first text block', async () => {
    const { p } = provider({}, async () =>
      message([
        { type: 'thinking', thinking: 'hm', signature: 's' },
        { type: 'text', text: '{"findings":[]}', citations: null },
      ] as never),
    );
    expect((await p.text(task, live())).raw).toEqual({ findings: [] });
  });

  it('counts cached and thinking tokens, and names the model that answered', async () => {
    const { p } = provider({}, async () =>
      answer('{}', { input_tokens: 100, cache_read_input_tokens: 600, cache_creation_input_tokens: 0, output_tokens: 50, output_tokens_details: { thinking_tokens: 30 } } as never),
    );
    const reply = await p.text(task, live());
    expect(reply.usage).toEqual({ calls: 1, inputTokens: 700, outputTokens: 50, cacheReadTokens: 600, cacheWriteTokens: 0, thinkingTokens: 30 });
    expect(reply.model).toBe('claude-test-answered');
  });

  it('logs one line per call', async () => {
    const log: unknown[] = [];
    const { p } = provider({ log: (e) => log.push(e) });
    await p.text(task, live());
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ kind: 'text', outcome: 'ok' });
  });

  it('keeps no more calls in flight than the limit', async () => {
    let inFlight = 0;
    let peak = 0;
    const { p } = provider({ concurrency: 3 }, async () => {
      inFlight++;
      peak = Math.max(peak, inFlight);
      await new Promise((r) => setTimeout(r, 5));
      inFlight--;
      return answer('{}');
    });
    await Promise.all(Array.from({ length: 12 }, () => p.text(task, live())));
    expect(peak).toBe(3);
  });
});

function apiError(status: number, type: string, headers: Record<string, string> = {}, extra: Record<string, unknown> = {}): Anthropic.APIError {
  return Anthropic.APIError.generate(status, { type: 'error', error: { type, message: 'x', ...extra } }, 'x', new Headers(headers));
}

const failing = (error: Error) => provider({}, async () => Promise.reject(error));

async function outcomeOf(error: Error): Promise<ModelCallError> {
  const { p } = failing(error);
  const err = await p.text(task, live()).catch((e: unknown) => e);
  expect(err).toBeInstanceOf(ModelCallError);
  return err as ModelCallError;
}

describe('AnthropicProvider refusals and cut-short answers', () => {
  it('gives a refusal as refused, with its category and usage, and asks one model once', async () => {
    const { p, calls } = provider({}, async () => ({ ...answer('', { input_tokens: 40, output_tokens: 3 }), stop_reason: 'refusal', stop_details: { type: 'refusal', category: 'bio', explanation: null } }) as unknown as Anthropic.Message);
    const err = (await p.text(task, live()).catch((e: unknown) => e)) as ModelCallError;
    expect(err).toBeInstanceOf(ModelCallError);
    expect(err.outcome).toBe('refused');
    expect(err.message).toBe('The model declined to answer.');
    expect(err.detail.category).toBe('bio');
    expect(err.detail.usage).toMatchObject({ calls: 1, inputTokens: 40, outputTokens: 3 });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.body.model).toBe('claude-test');
    expect(failureOf(err)).toEqual({ outcome: 'refused', message: 'The model declined to answer.', category: 'bio' });
  });

  it('gives a refusal with no category as refused with a null category', async () => {
    const { p } = provider({}, async () => ({ ...answer(''), stop_reason: 'refusal', stop_details: null }) as unknown as Anthropic.Message);
    const err = (await p.text(task, live()).catch((e: unknown) => e)) as ModelCallError;
    expect(err.outcome).toBe('refused');
    expect(err.detail.category).toBeNull();
  });

  it('gives an answer that stopped at the size limit as incomplete', async () => {
    const { p } = provider({}, async () => ({ ...answer('{"findings":['), stop_reason: 'max_tokens' }) as unknown as Anthropic.Message);
    const err = (await p.text(task, live()).catch((e: unknown) => e)) as ModelCallError;
    expect(err).toBeInstanceOf(ModelCallError);
    expect(err.outcome).toBe('incomplete');
    expect(err.message).toBe('The model’s answer was cut short.');
    expect(err.detail.usage?.calls).toBe(1);
  });

  it('gives text that is not JSON, and an answer with no text, as incomplete', async () => {
    for (const handler of [async () => answer('not json'), async () => message([{ type: 'thinking', thinking: 'hm', signature: 's' }] as never)]) {
      const { p } = provider({}, handler);
      const err = (await p.text(task, live()).catch((e: unknown) => e)) as ModelCallError;
      expect(err).toBeInstanceOf(ModelCallError);
      expect(err.outcome).toBe('incomplete');
    }
  });

  it('logs the outcome of a failed call', async () => {
    const log: CallLog[] = [];
    const { p } = provider({ log: (e) => log.push(e) }, async () => Promise.reject(apiError(401, 'authentication_error')));
    await p.text(task, live()).catch(() => undefined);
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ kind: 'text', outcome: 'auth', status: 401 });
  });
});

describe('AnthropicProvider time limits', () => {
  /** A call that ends when its signal ends, and never otherwise. */
  const hangs = async (_body: Anthropic.MessageCreateParamsNonStreaming, opts?: Options): Promise<Anthropic.Message> =>
    new Promise((_resolve, reject) => {
      const signal = opts?.signal;
      if (signal?.aborted) reject(new Anthropic.APIUserAbortError());
      signal?.addEventListener('abort', () => reject(new Anthropic.APIUserAbortError()));
    });

  it('gives the limit running out as timeout, with the seconds', async () => {
    const { p } = provider({ attemptMs: { text: 30 } }, hangs);
    const err = (await p.text(task, AbortSignal.timeout(5000)).catch((e: unknown) => e)) as ModelCallError;
    expect(err).toBeInstanceOf(ModelCallError);
    expect(err.outcome).toBe('timeout');
    expect(err.message).toBe('The model did not answer in time.');
    expect(typeof err.detail.seconds).toBe('number');
    expect(failureOf(err)?.seconds).toBe(err.detail.seconds);
  });

  it('gives the caller ending first as timeout too', async () => {
    const { p } = provider({ attemptMs: { text: 5000 } }, hangs);
    const err = (await p.text(task, AbortSignal.timeout(20)).catch((e: unknown) => e)) as ModelCallError;
    expect(err).toBeInstanceOf(ModelCallError);
    expect(err.outcome).toBe('timeout');
    expect(err.detail.seconds).toBeDefined();
  });

  it('gives any error that arrives while the caller has ended as timeout', async () => {
    const ended = new AbortController();
    ended.abort();
    const { p } = failing(new Error('socket hang up'));
    const err = (await p.text(task, ended.signal).catch((e: unknown) => e)) as ModelCallError;
    expect(err.outcome).toBe('timeout');
  });
});

describe('AnthropicProvider errors', () => {
  it('gives 429 as busy, with the seconds to wait when the header has them', async () => {
    const err = await outcomeOf(apiError(429, 'rate_limit_error', { 'retry-after': '7' }));
    expect(err.outcome).toBe('busy');
    expect(err.message).toBe('The model is busy (429).');
    expect(err.detail).toMatchObject({ status: 429, retryAfterSeconds: 7 });
    expect(failureOf(err)?.retryAfterSeconds).toBe(7);
  });

  it('gives 429 with no number in the header as busy without a wait', async () => {
    const err = await outcomeOf(apiError(429, 'rate_limit_error', { 'retry-after': 'Wed, 21 Oct 2026 07:28:00 GMT' }));
    expect(err.outcome).toBe('busy');
    expect(err.detail.retryAfterSeconds).toBeUndefined();
  });

  it('gives the spend limit as billing, although its status is 429', async () => {
    const err = await outcomeOf(apiError(429, 'rate_limit_error', {}, { details: { error_code: 'enforced_spend_limit_reached' } }));
    expect(err.outcome).toBe('billing');
    expect(err.message).toBe('The model account cannot be charged.');
  });

  it('gives 402 as billing', async () => {
    expect((await outcomeOf(apiError(402, 'billing_error'))).outcome).toBe('billing');
  });

  it('gives a billing error of any status as billing', async () => {
    expect((await outcomeOf(apiError(400, 'billing_error'))).outcome).toBe('billing');
  });

  it('gives 401 and 403 as auth', async () => {
    for (const status of [401, 403]) {
      const err = await outcomeOf(apiError(status, status === 401 ? 'authentication_error' : 'permission_error'));
      expect(err.outcome).toBe('auth');
      expect(err.message).toBe('The model key was not accepted.');
      expect(err.detail.status).toBe(status);
    }
  });

  it('gives 400, 404, 413 and 422 as invalid', async () => {
    for (const status of [400, 404, 413, 422]) {
      const err = await outcomeOf(apiError(status, 'invalid_request_error'));
      expect(err.outcome).toBe('invalid');
      expect(err.message).toBe('The model did not accept the request.');
      expect(err.detail.status).toBe(status);
    }
  });

  it('gives 500 and 529 as busy, with the status in the sentence', async () => {
    for (const status of [500, 529]) {
      const err = await outcomeOf(apiError(status, 'api_error'));
      expect(err.outcome).toBe('busy');
      expect(err.message).toBe(`The model is busy (${status}).`);
      expect(err.detail.status).toBe(status);
    }
  });

  it('gives 504 and 408 as timeout', async () => {
    for (const status of [504, 408]) {
      const err = await outcomeOf(apiError(status, 'timeout_error'));
      expect(err.outcome).toBe('timeout');
      expect(err.detail.status).toBe(status);
    }
  });

  it('gives a connection that failed as busy, and the SDK timing out as timeout', async () => {
    const lost = await outcomeOf(new Anthropic.APIConnectionError({ message: 'x' }));
    expect(lost.outcome).toBe('busy');
    expect(lost.message).toBe('The model could not be reached.');
    expect((await outcomeOf(new Anthropic.APIConnectionTimeoutError())).outcome).toBe('timeout');
  });

  it('throws an error that is not the SDK as it is', async () => {
    const { p } = failing(new TypeError('bug'));
    await expect(p.text(task, live())).rejects.toBeInstanceOf(TypeError);
  });

  it('gives every failure a type failureOf can read', async () => {
    const errors = [apiError(429, 'rate_limit_error'), apiError(402, 'billing_error'), apiError(401, 'authentication_error'), apiError(400, 'invalid_request_error'), apiError(529, 'overloaded_error'), apiError(504, 'timeout_error'), new Anthropic.APIConnectionError({ message: 'x' })];
    const expected = ['busy', 'billing', 'auth', 'invalid', 'busy', 'timeout', 'busy'];
    for (const [i, error] of errors.entries()) {
      const err = await outcomeOf(error);
      expect(err).toBeInstanceOf(ModelCallError);
      expect(failureOf(err)?.outcome).toBe(expected[i]);
    }
  });
});

describe('AnthropicProvider bound and countInput', () => {
  it('bounds a look by the bytes of its texts and the schema plus the tokens of its pictures, and counts nothing', async () => {
    const { p, counts } = provider();
    const strips = [await jpeg(1168, 384), await jpeg(1168, 384)];
    const items = [
      { target: target(1, 'COL-S0-C2'), strip: strips[0]! },
      { target: target(2, 'BM-S1-C2-C3'), strip: strips[1]! },
    ];
    const bound = await p.bound(
      { kind: 'look', items },
      live(),
    );
    const texts = ['Elements to judge: 2.', lookLine(items[0]!.target), lookLine(items[1]!.target)];
    expect(bound.outputTokens).toBe(8000);
    expect(bound.inputTokens).toBe(textTokenBound(LOOK_SYSTEM, ...texts, JSON.stringify(toAnthropic(FINDINGS_SCHEMA))) + 1176);
    expect(counts).toHaveLength(0);
  });

  it('bounds a text call with no picture by its bytes', async () => {
    const { p, counts } = provider();
    const bound = await p.bound({ kind: 'text', task }, live());
    expect(bound.outputTokens).toBe(4000);
    expect(bound.inputTokens).toBe(textTokenBound(task.system, task.user, JSON.stringify(toAnthropic(task.schema))));
    expect(counts).toHaveLength(0);
  });

  it('bounds the reading of a picture with the tokens of the picture', async () => {
    const { p, counts } = provider();
    const data = await jpeg(1168, 384);
    const bound = await p.bound({ kind: 'read', task: { ...task, file: { mimeType: 'image/jpeg', data } } }, live());
    expect(bound.outputTokens).toBe(8000);
    expect(bound.inputTokens).toBe(textTokenBound(task.system, task.user, JSON.stringify(toAnthropic(task.schema))) + 588);
    expect(counts).toHaveLength(0);
  });

  it('asks the API to count a PDF, once, and returns its figure', async () => {
    const { p, counts, calls } = provider({}, undefined, 4321);
    const bound = await p.bound({ kind: 'read', task: { ...task, file: { mimeType: 'application/pdf', data: Buffer.from('%PDF-1.4 test') } } }, live());
    expect(counts).toHaveLength(1);
    expect(bound).toEqual({ inputTokens: 4321, outputTokens: 8000 });
    expect(calls).toHaveLength(0);
  });

  it('counts a text call with the model, the instructions, the messages and the output config, and no size', async () => {
    const { p, counts } = provider({ effort: 'medium' }, undefined, 55);
    const n = await p.countInput({ kind: 'text', task }, live());
    expect(n).toBe(55);
    const body = counts[0]?.body as unknown as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(['messages', 'model', 'output_config', 'system']);
    expect(body.model).toBe('claude-test');
    expect(body.system).toEqual([{ type: 'text', text: 'Judge the work.', cache_control: { type: 'ephemeral' } }]);
    expect(body.messages).toEqual([{ role: 'user', content: [{ type: 'text', text: 'Question?' }] }]);
    expect((body.output_config as { effort: string }).effort).toBe('medium');
    expect(body).not.toHaveProperty('max_tokens');
  });

  it('gives a failed count a type', async () => {
    const client: ClaudeClient = { messages: { create: async () => answer(), countTokens: async () => Promise.reject(apiError(429, 'rate_limit_error', { 'retry-after': '3' })) } };
    const p = new AnthropicProvider('key', 'claude-test', { client });
    const err = (await p.countInput({ kind: 'text', task }, live()).catch((e: unknown) => e)) as ModelCallError;
    expect(err).toBeInstanceOf(ModelCallError);
    expect(err.outcome).toBe('busy');
    expect(err.detail.retryAfterSeconds).toBe(3);
  });
});
