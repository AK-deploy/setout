import { ApiError } from '@google/genai';
import { describe, expect, it } from 'vitest';
import { type CallLog, GeminiProvider, parseJson } from './gemini.js';
import { ModelCallError, ProviderBusyError } from './provider.js';

type Request = { model: string; config: { abortSignal: AbortSignal; thinkingConfig?: unknown } };
type Handler = (request: Request) => Promise<unknown>;

function provider(models: string[], handler: Handler, options: ConstructorParameters<typeof GeminiProvider>[2] = {}) {
  const calls: Request[] = [];
  const log: CallLog[] = [];
  const client = {
    models: {
      generateContent: async (request: Request) => {
        calls.push(request);
        return handler(request);
      },
    },
  };
  const p = new GeminiProvider('key', models, { client: client as never, log: (e) => log.push(e), ...options });
  return { p, calls, log };
}

const ok = (text: string, usage = { promptTokenCount: 100, candidatesTokenCount: 20, thoughtsTokenCount: 30 }) => ({ text, usageMetadata: usage });
const task = { system: 's', user: 'u', schema: { type: 'object' as const, properties: {}, required: [] }, standin: {} };
const never = (signal: AbortSignal) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted'))));

describe('parseJson', () => {
  it('reads JSON, with or without a code fence, and gives undefined otherwise', () => {
    expect(parseJson('{"a":1}')).toEqual({ a: 1 });
    expect(parseJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(parseJson('not json')).toBeUndefined();
    expect(parseJson(undefined)).toBeUndefined();
  });
});

describe('GeminiProvider', () => {
  it('returns the parsed answer and counts thinking tokens as output', async () => {
    const { p, calls } = provider(['a'], async () => ok('{"findings":[]}'));
    const reply = await p.text(task, AbortSignal.timeout(1000));
    expect(reply).toEqual({ raw: { findings: [] }, usage: { calls: 1, inputTokens: 100, outputTokens: 50, thinkingTokens: 30 }, model: 'a' });
    expect(calls[0]?.config.thinkingConfig).toEqual({ thinkingLevel: 'LOW' });
  });

  it('tries the next model when the first is busy', async () => {
    const { p, log } = provider(['a', 'b'], async (r) => {
      if (r.model === 'a') throw new ApiError({ status: 429, message: 'quota' });
      return ok('{}');
    });
    expect((await p.text(task, AbortSignal.timeout(1000))).model).toBe('b');
    expect(log.map((l) => [l.model, l.outcome])).toEqual([['a', 'busy'], ['b', 'ok']]);
  });

  it('gives up on a model that hangs and tries the next', async () => {
    const { p, log } = provider(['a', 'b'], (r) => (r.model === 'a' ? never(r.config.abortSignal) : Promise.resolve(ok('{}'))), { attemptMs: { text: 30 } });
    expect((await p.text(task, AbortSignal.timeout(2000))).model).toBe('b');
    expect(log[0]).toMatchObject({ model: 'a', outcome: 'timeout' });
  });

  it('says the model is busy when every model fails or the budget runs out', async () => {
    const busy = provider(['a', 'b'], async () => {
      throw new ApiError({ status: 503, message: 'overloaded' });
    });
    await expect(busy.p.text(task, AbortSignal.timeout(1000))).rejects.toBeInstanceOf(ProviderBusyError);
    const slow = provider(['a', 'b'], (r) => never(r.config.abortSignal));
    const late = await slow.p.text(task, AbortSignal.timeout(30)).catch((err: unknown) => err);
    expect(late).toBeInstanceOf(ModelCallError);
    expect(late).not.toBeInstanceOf(ProviderBusyError);
    expect(late).toMatchObject({ outcome: 'timeout', message: 'The model did not answer in time.' });
    expect((late as ModelCallError).detail.seconds).toBeTypeOf('number');
    expect(slow.calls).toHaveLength(1);
  });

  it('does not retry a request the API calls invalid', async () => {
    const { p, calls } = provider(['a', 'b'], async () => {
      throw new ApiError({ status: 400, message: 'bad schema' });
    });
    await expect(p.text(task, AbortSignal.timeout(1000))).rejects.toBeInstanceOf(ApiError);
    expect(calls).toHaveLength(1);
  });

  it('drops the thinking setting for a model that refuses it, and remembers', async () => {
    const { p, calls } = provider(['lite'], async (r) => {
      if (r.config.thinkingConfig) throw new ApiError({ status: 400, message: 'Thinking level LOW is not supported for this model.' });
      return ok('{}');
    });
    await p.text(task, AbortSignal.timeout(1000));
    await p.text(task, AbortSignal.timeout(1000));
    expect(calls.map((c) => Boolean(c.config.thinkingConfig))).toEqual([true, false, false]);
  });

  it('sends no thinking setting when thinking is off', async () => {
    const { p, calls } = provider(['a'], async () => ok('{}'), { thinking: 'off' });
    await p.text(task, AbortSignal.timeout(1000));
    expect(calls[0]?.config.thinkingConfig).toBeUndefined();
  });

  it('keeps no more calls in flight than the limit', async () => {
    let inFlight = 0;
    let peak = 0;
    const { p } = provider(
      ['a'],
      async () => {
        inFlight++;
        peak = Math.max(peak, inFlight);
        await new Promise((r) => setTimeout(r, 5));
        inFlight--;
        return ok('{}');
      },
      { concurrency: 3 },
    );
    await Promise.all(Array.from({ length: 12 }, () => p.text(task, AbortSignal.timeout(2000))));
    expect(peak).toBe(3);
  });
});
