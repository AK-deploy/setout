import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Usage } from '../../shared/api.js';
import { Ledger, LedgerError, type LedgerLine } from './ledger.js';
import { MeteredProvider } from './metered.js';
import { PRICES } from './prices.js';
import {
  type DocumentTask,
  failureOf,
  type LookItem,
  type ModelCall,
  ModelCallError,
  ProviderBusyError,
  type ModelReply,
  type Provider,
  type TextTask,
  type TokenBound,
} from './provider.js';

const price = PRICES['claude-opus-5-5'];
const usage = (inputTokens = 1000, outputTokens = 100, extra: Partial<Usage> = {}): Usage => ({ calls: 1, inputTokens, outputTokens, ...extra });

let dir: string;
let file: string;
let ledger: Ledger;

beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'metered-'));
  file = path.join(dir, 'ledger', 'model-calls.jsonl');
  ledger = await Ledger.open(file);
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

/** An inner provider with a fixed answer; `answer` can be replaced per test. */
class Inner implements Provider {
  readonly mode = 'live' as const;
  readonly model = 'claude-opus-5-5';
  calls = 0;
  answer: () => Promise<ModelReply> = async () => ({ raw: {}, usage: usage(), model: 'claude-opus-5-5' });
  bound?: (call: ModelCall, signal: AbortSignal) => Promise<TokenBound>;
  async look(_items: LookItem[], _signal: AbortSignal, _purpose?: string): Promise<ModelReply> {
    this.calls += 1;
    return this.answer();
  }
  async text(_task: TextTask): Promise<ModelReply> {
    this.calls += 1;
    return this.answer();
  }
  async read(_task: DocumentTask): Promise<ModelReply> {
    this.calls += 1;
    return this.answer();
  }
}

const signal = new AbortController().signal;
const items: LookItem[] = [];
const textTask = (purpose?: TextTask['purpose']): TextTask => ({ system: 's', user: 'u', schema: { type: 'object', properties: {} } as never, purpose });

function meter(inner: Provider, capUsd = 100) {
  return new MeteredProvider(inner, { name: 'anthropic', ledger, capUsd, price, usdInr: 88, now: () => new Date('2026-12-09T10:00:00.000Z') });
}

async function lines(): Promise<LedgerLine[]> {
  const text = await readFile(file, 'utf8');
  return text.split('\n').filter(Boolean).map((l) => JSON.parse(l) as LedgerLine);
}

async function rejection(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (err) {
    return err;
  }
  throw new Error('The call did not reject.');
}

describe('MeteredProvider', () => {
  it('prices a call from the table and writes one line', async () => {
    const reply = await meter(new Inner()).look(items, signal, 'first_look');
    expect(reply.usage.costUsd).toBe(0.006);
    const [line, ...rest] = await lines();
    expect(rest).toEqual([]);
    expect(line).toMatchObject({
      at: '2026-12-09T10:00:00.000Z',
      provider: 'anthropic',
      model: 'claude-opus-5-5',
      kind: 'look',
      purpose: 'first_look',
      outcome: 'ok',
      inputTokens: 1000,
      outputTokens: 100,
      costUsd: 0.006,
      costBasis: 'reported',
      usdInr: 88,
      costInr: 0.53,
    });
  });

  it('names the purpose, or the kind when there is none', async () => {
    const metered = meter(new Inner());
    await metered.look(items, signal);
    await metered.text(textTask('question'), signal);
    await metered.text(textTask(), signal);
    expect((await lines()).map((l) => [l.kind, l.purpose])).toEqual([
      ['look', 'look'],
      ['text', 'question'],
      ['text', 'text'],
    ]);
  });

  it('passes the purpose and the signal through unchanged', async () => {
    const inner = new Inner();
    const spy = vi.spyOn(inner, 'look');
    await meter(inner).look(items, signal, 'second_look');
    expect(spy).toHaveBeenCalledWith(items, signal, 'second_look');
  });

  it('refuses a call once the cap is reached, without calling the inner provider', async () => {
    await ledger.record(await seedLine(0.01));
    const inner = new Inner();
    const err = await rejection(meter(inner, 0.01).look(items, signal));
    expect(err).toBeInstanceOf(ModelCallError);
    expect((err as ModelCallError).outcome).toBe('budget_reached');
    expect(failureOf(err)).toMatchObject({ outcome: 'budget_reached', message: 'The spending limit for the AI model is reached.', spentUsd: 0.01, capUsd: 0.01 });
    expect(inner.calls).toBe(0);
    const all = await lines();
    expect(all).toHaveLength(2);
    expect(all[1]).toMatchObject({ outcome: 'budget_reached', costUsd: 0, costBasis: 'none', inputTokens: 0, outputTokens: 0, ms: 0 });
  });

  it('refuses a call whose own worst case is over the cap, at once and without sending it', async () => {
    const inner = new Inner();
    inner.bound = async () => ({ inputTokens: 47_500, outputTokens: 0 }); // 0.19
    const err = await rejection(meter(inner, 0.01).look(items, signal));
    expect((err as ModelCallError).outcome).toBe('budget_reached');
    expect(failureOf(err)).toMatchObject({ spentUsd: 0, capUsd: 0.01 });
    expect(inner.calls).toBe(0);
    expect(await lines()).toMatchObject([{ outcome: 'budget_reached', costUsd: 0, ms: 0 }]);
  });

  it('makes a call wait for room beside the calls in flight and runs it when one ends', async () => {
    const inner = new Inner();
    inner.bound = async () => ({ inputTokens: 100_000, outputTokens: 0 }); // 0.40 at 4 USD per million
    const release: (() => void)[] = [];
    inner.answer = () => new Promise((resolve) => release.push(() => resolve({ raw: {}, usage: usage(), model: 'claude-opus-5-5' })));
    const metered = meter(inner, 1);
    const outcomes: string[] = [];
    const started = [0, 1, 2].map((i) =>
      metered.look(items, signal).then(
        () => outcomes.push('ok'),
        (err: unknown) => outcomes.push(`${i}:${(err as ModelCallError).outcome}`),
      ),
    );
    await vi.waitFor(() => expect(release).toHaveLength(2));
    // The third fits by what is spent, not beside the two in flight: it waits, it is not refused.
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(inner.calls).toBe(2);
    expect(outcomes).toEqual([]);
    release[0]();
    await vi.waitFor(() => expect(release).toHaveLength(3));
    release[1]();
    release[2]();
    await Promise.all(started);
    expect(outcomes).toEqual(['ok', 'ok', 'ok']);
    expect(inner.calls).toBe(3);
    expect((await lines()).map((l) => l.outcome)).toEqual(['ok', 'ok', 'ok']);
  });

  it('runs five calls of a check under a cap of 0.5 with never more than two in flight', async () => {
    const inner = new Inner();
    inner.bound = async () => ({ inputTokens: 47_500, outputTokens: 0 }); // 0.19
    let flying = 0;
    let most = 0;
    inner.answer = async () => {
      flying += 1;
      most = Math.max(most, flying);
      await new Promise((resolve) => setTimeout(resolve, 15));
      flying -= 1;
      return { raw: {}, usage: usage(2500, 0), model: 'claude-opus-5-5' }; // 0.01
    };
    const metered = meter(inner, 0.5);
    const replies = await Promise.all([0, 1, 2, 3, 4].map(() => metered.look(items, signal)));
    expect(replies.map((r) => r.usage.costUsd)).toEqual([0.01, 0.01, 0.01, 0.01, 0.01]);
    expect(most).toBe(2);
    const all = await lines();
    expect(all).toHaveLength(5);
    expect(all.every((l) => l.outcome === 'ok')).toBe(true);
  });

  it('ends a waiting call whose signal aborts as a time-out before it was sent', async () => {
    const inner = new Inner();
    inner.bound = async () => ({ inputTokens: 100_000, outputTokens: 0 }); // 0.40
    const release: (() => void)[] = [];
    inner.answer = () => new Promise((resolve) => release.push(() => resolve({ raw: {}, usage: usage(), model: 'claude-opus-5-5' })));
    const metered = meter(inner, 1);
    const first = [metered.look(items, signal), metered.look(items, signal)];
    await vi.waitFor(() => expect(release).toHaveLength(2));
    const controller = new AbortController();
    const waiting = rejection(metered.look(items, controller.signal));
    await new Promise((resolve) => setTimeout(resolve, 20));
    controller.abort();
    const err = await waiting;
    expect(err).toBeInstanceOf(ModelCallError);
    expect((err as ModelCallError).outcome).toBe('timeout');
    expect((err as ModelCallError).message).toBe('The model did not answer in time.');
    expect(inner.calls).toBe(2);
    release.forEach((go) => go());
    await Promise.all(first);
    const all = await lines();
    expect(all.map((l) => l.outcome)).toEqual(['timeout', 'ok', 'ok']);
    expect(all[0]).toMatchObject({ ms: 0, costUsd: 0, costBasis: 'none', inputTokens: 0, outputTokens: 0 });
  });

  it('refuses a waiting call when the calls in flight end over the cap', async () => {
    const inner = new Inner();
    inner.bound = async () => ({ inputTokens: 47_500, outputTokens: 0 }); // 0.19
    const release: (() => void)[] = [];
    inner.answer = () => new Promise((resolve) => release.push(() => resolve({ raw: {}, usage: usage(50_000, 0), model: 'claude-opus-5-5' }))); // 0.20 each
    const metered = meter(inner, 0.5);
    const done = [metered.look(items, signal), metered.look(items, signal)];
    await vi.waitFor(() => expect(release).toHaveLength(2));
    const waiting = rejection(metered.look(items, signal));
    await new Promise((resolve) => setTimeout(resolve, 20));
    release.forEach((go) => go());
    await Promise.all(done);
    const err = await waiting;
    expect((err as ModelCallError).outcome).toBe('budget_reached');
    expect(failureOf(err)).toMatchObject({ spentUsd: 0.4, capUsd: 0.5 });
    expect(inner.calls).toBe(2);
    expect((await lines()).map((l) => l.outcome)).toEqual(['ok', 'ok', 'budget_reached']);
  });

  it('prices a time-out at the worst case, a busy at 0, and a refusal at its usage; each error is rethrown unchanged', async () => {
    const inner = new Inner();
    inner.bound = async () => ({ inputTokens: 10_000, outputTokens: 1_000 }); // 0.04 + 0.02
    const metered = meter(inner);

    const timeout = new ModelCallError('timeout', 'slow', { seconds: 30 });
    inner.answer = async () => Promise.reject(timeout);
    expect(await rejection(metered.look(items, signal))).toBe(timeout);

    const busy = new ProviderBusyError('busy');
    inner.answer = async () => Promise.reject(busy);
    expect(await rejection(metered.look(items, signal))).toBe(busy);

    const refused = new ModelCallError('refused', 'no', { usage: usage(2000, 50) });
    inner.answer = async () => Promise.reject(refused);
    expect(await rejection(metered.look(items, signal))).toBe(refused);

    const plain = new Error('boom');
    inner.answer = async () => Promise.reject(plain);
    expect(await rejection(metered.look(items, signal))).toBe(plain);

    const all = await lines();
    expect(all.map((l) => [l.outcome, l.costUsd, l.costBasis])).toEqual([
      ['timeout', 0.06, 'upper_bound'],
      ['busy', 0, 'none'],
      ['refused', 0.009, 'reported'],
      ['error', 0, 'none'],
    ]);
    expect(all[2]).toMatchObject({ inputTokens: 2000, outputTokens: 50 });
  });

  it('does not charge a time-out when there is no bound', async () => {
    const inner = new Inner();
    inner.answer = async () => Promise.reject(new ModelCallError('timeout', 'slow'));
    await rejection(meter(inner).look(items, signal));
    expect((await lines())[0]).toMatchObject({ outcome: 'timeout', costUsd: 0, costBasis: 'none' });
  });

  it('fails the call with its own outcome when the bound cannot be had', async () => {
    const inner = new Inner();
    const failed = new ModelCallError('invalid', 'count failed');
    inner.bound = async () => Promise.reject(failed);
    expect(await rejection(meter(inner).look(items, signal))).toBe(failed);
    expect(inner.calls).toBe(0);
  });

  it('refuses a provider without a bound only once the total has reached the cap', async () => {
    const inner = new Inner();
    const metered = meter(inner, 0.006);
    await metered.look(items, signal); // 0.006 spent, cap 0.006: not reached before this call
    const err = await rejection(metered.look(items, signal));
    expect((err as ModelCallError).outcome).toBe('budget_reached');
    expect(inner.calls).toBe(1);
  });

  it('reports what was spent and what is left', async () => {
    const metered = meter(new Inner(), 1);
    expect(metered.spend()).toEqual({ capUsd: 1, spentUsd: 0, leftUsd: 1, reached: false });
    await metered.look(items, signal);
    expect(metered.spend()).toEqual({ capUsd: 1, spentUsd: 0.006, leftUsd: 0.994, reached: false });
  });

  it('counts a call whose line cannot be written, and refuses the next one at the sync', async () => {
    const inner = new Inner();
    inner.answer = async () => {
      await rm(path.dirname(file), { recursive: true, force: true });
      return { raw: {}, usage: usage(), model: 'claude-opus-5-5' };
    };
    const metered = meter(inner, 1);
    expect(await rejection(metered.look(items, signal))).toBeInstanceOf(LedgerError);
    expect(metered.spend().spentUsd).toBe(0.006);
    expect(await rejection(metered.look(items, signal))).toBeInstanceOf(LedgerError);
    expect(inner.calls).toBe(1);
  });
});

async function seedLine(costUsd: number): Promise<LedgerLine> {
  return {
    at: '2026-12-09T09:00:00.000Z',
    provider: 'anthropic',
    model: 'claude-opus-5-5',
    kind: 'look',
    purpose: 'first_look',
    outcome: 'ok',
    ms: 1,
    inputTokens: 1,
    outputTokens: 1,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    costUsd,
    costBasis: 'reported',
    usdInr: 88,
    costInr: costUsd * 88,
  };
}
