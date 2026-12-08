import { appendFile, mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Ledger, LedgerError, type LedgerLine } from './ledger.js';

let dir: string;
let file: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'ledger-'));
  file = path.join(dir, 'ledger', 'model-calls.jsonl');
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

function line(costUsd: number, extra: Partial<LedgerLine> = {}): LedgerLine {
  return {
    at: '2026-12-09T10:00:00.000Z',
    provider: 'anthropic',
    model: 'claude-opus-5-5',
    kind: 'look',
    purpose: 'first_look',
    outcome: 'ok',
    ms: 1200,
    inputTokens: 1000,
    outputTokens: 100,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    costUsd,
    costBasis: 'reported',
    usdInr: 90,
    costInr: costUsd * 90,
    ...extra,
  };
}

describe('Ledger', () => {
  it('starts at 0 and creates the file with its directory', async () => {
    const ledger = await Ledger.open(file);
    expect(ledger.totalUsd).toBe(0);
    expect((await stat(file)).isFile()).toBe(true);
  });

  it('adds records and writes one parsable line each', async () => {
    const ledger = await Ledger.open(file);
    const a = line(0.01);
    const b = line(0.02, { purpose: 'second_look' });
    await ledger.record(a);
    await ledger.record(b);
    expect(ledger.totalUsd).toBe(0.03);
    const lines = (await readFile(file, 'utf8')).split('\n');
    expect(lines.pop()).toBe('');
    expect(lines.map((l) => JSON.parse(l))).toEqual([a, b]);
  });

  it('a second open on the same file starts at the total', async () => {
    const first = await Ledger.open(file);
    await first.record(line(0.01));
    await first.record(line(0.02));
    const second = await Ledger.open(file);
    expect(second.totalUsd).toBe(0.03);
  });

  it('two objects on one file count each other after sync', async () => {
    const a = await Ledger.open(file);
    const b = await Ledger.open(file);
    await a.record(line(0.01));
    await b.record(line(0.02));
    await a.sync();
    expect(a.totalUsd).toBe(0.03);
    expect(b.totalUsd).toBe(0.03);
  });

  it('does not count a half line, and counts it once when completed', async () => {
    const ledger = await Ledger.open(file);
    const whole = JSON.stringify(line(0.05));
    await appendFile(file, whole.slice(0, 20));
    await ledger.sync();
    expect(ledger.totalUsd).toBe(0);
    await appendFile(file, whole.slice(20) + '\n');
    await ledger.sync();
    expect(ledger.totalUsd).toBe(0.05);
    await ledger.sync();
    expect(ledger.totalUsd).toBe(0.05);
  });

  it('rejects a line that is not JSON with the line number', async () => {
    await Ledger.open(file);
    await appendFile(file, JSON.stringify(line(0.01)) + '\nnot json\n');
    const err = await Ledger.open(file).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(LedgerError);
    expect((err as Error).message).toContain('line 2');
    expect((err as Error).message).toContain(file);
  });

  it('rejects a line without a numeric costUsd', async () => {
    await Ledger.open(file);
    await appendFile(file, '{"costUsd":"1"}\n');
    await expect(Ledger.open(file)).rejects.toThrow(/line 1/);
  });

  it('ten records started together leave ten whole lines and the right total', async () => {
    const ledger = await Ledger.open(file);
    await Promise.all(Array.from({ length: 10 }, () => ledger.record(line(0.01))));
    expect(ledger.totalUsd).toBe(0.1);
    const lines = (await readFile(file, 'utf8')).split('\n');
    expect(lines.pop()).toBe('');
    expect(lines).toHaveLength(10);
    for (const l of lines) expect(JSON.parse(l).costUsd).toBe(0.01);
  });

  it('a removed directory is a LedgerError naming the file, for sync and record', async () => {
    const ledger = await Ledger.open(file);
    await rm(dir, { recursive: true });
    const synced = await ledger.sync().catch((e: unknown) => e);
    expect(synced).toBeInstanceOf(LedgerError);
    expect((synced as Error).message).toContain(file);
    const recorded = await ledger.record(line(0.01)).catch((e: unknown) => e);
    expect(recorded).toBeInstanceOf(LedgerError);
    expect((recorded as Error).message).toContain(file);
  });
});
