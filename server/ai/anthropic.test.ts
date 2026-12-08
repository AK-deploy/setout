import type Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';
import type { Mark } from '../../shared/api.js';
import { demoProject } from '../../shared/demo.js';
import type { MarkedElement } from '../../shared/repair.js';
import { LOOK_SYSTEM, lookLine } from '../prompts.js';
import { AnthropicProvider, type AnthropicOptions, type ClaudeClient, MAX_TOKENS } from './anthropic.js';
import { ModelCallError } from './provider.js';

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

function provider(options: AnthropicOptions = {}, handler: (body: Anthropic.MessageCreateParamsNonStreaming) => Promise<Anthropic.Message> = async () => answer()) {
  const calls: { body: Anthropic.MessageCreateParamsNonStreaming; options?: Options }[] = [];
  const client: ClaudeClient = {
    messages: {
      create: async (body, opts) => {
        calls.push({ body, options: opts });
        return handler(body);
      },
      countTokens: async () => ({ input_tokens: 0 }),
    },
  };
  const p = new AnthropicProvider('key', 'claude-test', { client, ...options });
  return { p, calls };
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
