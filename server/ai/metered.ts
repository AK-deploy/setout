import type { Usage } from '../../shared/api.js';
import type { Ledger, LedgerLine } from './ledger.js';
import {
  type CallKind,
  type CallPurpose,
  type DocumentTask,
  type LookItem,
  type ModelCall,
  ModelCallError,
  type ModelReply,
  type Provider,
  type Spend,
  type TextTask,
} from './provider.js';
import { callCostUsd, type Price, toInr, worstCaseUsd } from './prices.js';

export interface MeterOptions {
  name: 'anthropic' | 'gemini';
  ledger: Ledger;
  capUsd: number;
  price: Price;
  usdInr: number;
  now?: () => Date;
}

const NO_TOKENS: Usage = { calls: 0, inputTokens: 0, outputTokens: 0 };

/**
 * Puts a spending cap and a ledger round any live provider. Every call is priced from the table and
 * written as one line; a call that could take the total past the cap is refused before it is made.
 */
export class MeteredProvider implements Provider {
  readonly mode = 'live' as const;
  /** Dollars held for calls that are in flight, at their worst case. */
  private held = 0;
  /** Dollars of calls that were made but whose line could not be written. */
  private unrecordedUsd = 0;

  constructor(
    private readonly inner: Provider,
    private readonly options: MeterOptions,
  ) {}

  get model(): string {
    return this.inner.model;
  }

  spend(): Spend {
    const { capUsd, ledger } = this.options;
    const spentUsd = ledger.totalUsd + this.unrecordedUsd;
    return { capUsd, spentUsd, leftUsd: Math.max(0, capUsd - spentUsd), reached: spentUsd >= capUsd };
  }

  look(items: LookItem[], signal: AbortSignal, purpose?: CallPurpose): Promise<ModelReply> {
    return this.run({ kind: 'look', items }, purpose, signal, () => this.inner.look(items, signal, purpose));
  }

  text(task: TextTask, signal: AbortSignal): Promise<ModelReply> {
    return this.run({ kind: 'text', task }, task.purpose, signal, () => this.inner.text(task, signal));
  }

  read(task: DocumentTask, signal: AbortSignal): Promise<ModelReply> {
    return this.run({ kind: 'read', task }, task.purpose, signal, () => this.inner.read(task, signal));
  }

  private async run(call: ModelCall, purpose: CallPurpose | undefined, signal: AbortSignal, send: () => Promise<ModelReply>): Promise<ModelReply> {
    const { ledger, capUsd, price } = this.options;
    // A failed count is the call's own failure: the call is not made.
    const bound = await this.inner.bound?.(call, signal);
    const most = bound ? worstCaseUsd(price, bound) : 0;
    await ledger.sync();

    // The test and the hold are one synchronous stretch: no await between them.
    const spent = ledger.totalUsd + this.unrecordedUsd;
    if (spent >= capUsd || spent + this.held + most > capUsd) {
      await ledger.record(this.line(call, purpose, { outcome: 'budget_reached', model: this.inner.model, ms: 0, usage: NO_TOKENS, costUsd: 0, costBasis: 'none' }));
      throw new ModelCallError('budget_reached', 'The spending limit for the AI model is reached.', { spentUsd: spent, capUsd });
    }
    this.held += most;

    const started = Date.now();
    let reply: ModelReply | undefined;
    let failure: unknown;
    try {
      reply = await send();
    } catch (err) {
      failure = err;
    }
    const ms = Date.now() - started;

    let line: LedgerLine;
    let costUsd: number;
    if (reply) {
      costUsd = callCostUsd(price, reply.usage);
      line = this.line(call, purpose, { outcome: 'ok', model: reply.model || this.inner.model, ms, usage: reply.usage, costUsd, costBasis: 'reported' });
    } else if (failure instanceof ModelCallError) {
      const usage = failure.detail.usage;
      let costBasis: LedgerLine['costBasis'] = 'none';
      costUsd = 0;
      if (usage) {
        costUsd = callCostUsd(price, usage);
        costBasis = 'reported';
      } else if (failure.outcome === 'timeout' && most > 0) {
        costUsd = most;
        costBasis = 'upper_bound';
      }
      line = this.line(call, purpose, { outcome: failure.outcome, model: this.inner.model, ms, usage: usage ?? NO_TOKENS, costUsd, costBasis });
    } else {
      costUsd = 0;
      line = this.line(call, purpose, { outcome: 'error', model: this.inner.model, ms, usage: NO_TOKENS, costUsd, costBasis: 'none' });
    }

    try {
      await ledger.record(line);
    } catch (err) {
      this.unrecordedUsd += costUsd;
      throw err;
    } finally {
      this.held -= most;
    }

    if (reply) return { ...reply, usage: { ...reply.usage, costUsd } };
    throw failure;
  }

  private line(
    call: ModelCall,
    purpose: CallPurpose | undefined,
    result: { outcome: LedgerLine['outcome']; model: string; ms: number; usage: Usage; costUsd: number; costBasis: LedgerLine['costBasis'] },
  ): LedgerLine {
    const { options } = this;
    const kind: CallKind = call.kind;
    const { usage } = result;
    const line: LedgerLine = {
      at: (options.now?.() ?? new Date()).toISOString(),
      provider: options.name,
      model: result.model,
      kind,
      purpose: purpose ?? kind,
      outcome: result.outcome,
      ms: result.ms,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      cacheReadTokens: usage.cacheReadTokens ?? 0,
      cacheWriteTokens: usage.cacheWriteTokens ?? 0,
      costUsd: result.costUsd,
      costBasis: result.costBasis,
      usdInr: options.usdInr,
      costInr: toInr(result.costUsd, options.usdInr),
    };
    if (usage.thinkingTokens !== undefined) line.thinkingTokens = usage.thinkingTokens;
    return line;
  }
}
