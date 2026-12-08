import { appendFile, mkdir, open, stat } from 'node:fs/promises';
import path from 'node:path';
import type { ModelOutcome } from '../../shared/api.js';
import type { CallKind, CallPurpose } from './provider.js';

/** One model call, as one line of the ledger file. No session id, address, picture, prompt or answer. */
export interface LedgerLine {
  at: string;
  provider: 'anthropic' | 'gemini';
  model: string;
  kind: CallKind;
  purpose: CallPurpose | CallKind;
  outcome: 'ok' | 'error' | ModelOutcome;
  ms: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  thinkingTokens?: number;
  costUsd: number;
  costBasis: 'reported' | 'upper_bound' | 'none';
  usdInr: number;
  costInr: number;
}

/** The ledger file cannot be read, written or understood. */
export class LedgerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LedgerError';
  }
}

function reason(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * A file of one JSON line per model call. The total spent is the sum of the file, read from where
 * this object last stopped, so lines written by another process are counted too.
 */
export class Ledger {
  private offset = 0;
  private lines = 0;
  private total = 0;
  private writes: Promise<unknown> = Promise.resolve();
  private reads: Promise<unknown> = Promise.resolve();

  private constructor(readonly file: string) {}

  static async open(file: string): Promise<Ledger> {
    try {
      await mkdir(path.dirname(file), { recursive: true });
      const handle = await open(file, 'a');
      await handle.close();
    } catch (err) {
      throw new LedgerError(`The ledger file ${file} cannot be created: ${reason(err)}`);
    }
    const ledger = new Ledger(file);
    await ledger.sync();
    return ledger;
  }

  /** Read the whole lines added since the last read and add their cost. */
  sync(): Promise<void> {
    const next = this.reads.then(() => this.readNew());
    this.reads = next.catch(() => undefined);
    return next;
  }

  private async readNew(): Promise<void> {
    let chunk: Buffer;
    let from = this.offset;
    let lineNo = this.lines;
    let sum = this.total;
    try {
      const { size } = await stat(this.file);
      if (size < from) {
        from = 0;
        lineNo = 0;
        sum = 0;
      }
      const handle = await open(this.file, 'r');
      try {
        chunk = Buffer.alloc(size - from);
        let got = 0;
        while (got < chunk.length) {
          const { bytesRead } = await handle.read(chunk, got, chunk.length - got, from + got);
          if (bytesRead === 0) break;
          got += bytesRead;
        }
        chunk = chunk.subarray(0, got);
      } finally {
        await handle.close();
      }
    } catch (err) {
      throw new LedgerError(`The ledger file ${this.file} cannot be read: ${reason(err)}`);
    }
    const end = chunk.lastIndexOf(0x0a) + 1;
    if (end > 0) {
      const text = chunk.subarray(0, end).toString('utf8');
      for (const line of text.split('\n').slice(0, -1)) {
        lineNo += 1;
        if (line.trim() === '') continue;
        let cost: unknown;
        try {
          cost = (JSON.parse(line) as { costUsd?: unknown } | null)?.costUsd;
        } catch {
          throw new LedgerError(`The ledger file ${this.file} has a line that is not JSON: line ${lineNo}.`);
        }
        if (typeof cost !== 'number' || !Number.isFinite(cost)) {
          throw new LedgerError(`The ledger file ${this.file} has a line without a numeric costUsd: line ${lineNo}.`);
        }
        sum += cost;
      }
    }
    this.offset = from + end;
    this.lines = lineNo;
    this.total = sum;
  }

  /** Append one line, then read the file again so every line written so far is counted. */
  record(line: LedgerLine): Promise<void> {
    const task = async () => {
      try {
        await appendFile(this.file, JSON.stringify(line) + '\n');
      } catch (err) {
        throw new LedgerError(`The ledger file ${this.file} cannot be written: ${reason(err)}`);
      }
      await this.sync();
    };
    const next = this.writes.then(task, task);
    this.writes = next.catch(() => undefined);
    return next;
  }

  get totalUsd(): number {
    return Math.round(this.total * 1e6) / 1e6;
  }
}
