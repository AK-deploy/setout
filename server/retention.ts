import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Store } from './store.js';

/** The purge runs at most this often, however many times the server starts. */
export const PURGE_EVERY_MS = 24 * 60 * 60 * 1000;

/** The file in the data folder that says when the purge last began: `{ "at": "<time>" }`. */
export const PURGE_MARKER = 'retention.json';

export interface PurgeDeps {
  store: Pick<Store, 'purge'>;
  dataDir: string;
  retentionDays: number;
  now?: () => Date;
}

/** `ran` false: a purge began less than a day ago, at `lastAt`, so nothing was walked. `ran` true: how many records went. */
export type PurgeResult = { ran: false; lastAt: string } | { ran: true; purged: number };

/** When the last purge began, in milliseconds; undefined when the marker is absent or does not hold a time. */
async function lastPurge(file: string): Promise<number | undefined> {
  let text: string;
  try {
    text = await readFile(file, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw err;
  }
  try {
    const at = Date.parse((JSON.parse(text) as { at?: unknown }).at as string);
    return Number.isFinite(at) ? at : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Delete what is older than the retention, at most once a day. The time of the last purge is one
 * small file in the data folder, read first (one read), so a server that starts many times a day,
 * or a second revision on the same data, does not walk every record each time. The marker is
 * written before the walk: an instance that starts while this one is walking does not walk too.
 * A walk that fails is tried again a day later; the caller logs the failure.
 */
export async function purgeIfDue(deps: PurgeDeps): Promise<PurgeResult> {
  const now = deps.now?.() ?? new Date();
  const file = path.join(deps.dataDir, PURGE_MARKER);
  const last = await lastPurge(file);
  if (last !== undefined && now.getTime() - last < PURGE_EVERY_MS && last <= now.getTime()) return { ran: false, lastAt: new Date(last).toISOString() };
  await mkdir(deps.dataDir, { recursive: true });
  await writeFile(file, JSON.stringify({ at: now.toISOString() }));
  const cut = new Date(now.getTime() - deps.retentionDays * 24 * 60 * 60 * 1000);
  return { ran: true, purged: await deps.store.purge(cut) };
}
