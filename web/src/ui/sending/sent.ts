import { recall, remember } from '../../lib/session';

/** What this browser knows about the message of one finding. It never knows whether the message was sent: `markedAt` is the person saying so. */
export interface SentRecord {
  openedAt: string;
  markedAt?: string;
}

const KEY = 'sent';
const KEEP = 200;

/** The records of this visit. They are kept here as well as in storage, so the page still works when the browser refuses storage. */
const visit = new Map<string, SentRecord>();

const idOf = (runId: string, n: number) => `${runId}:${n}`;

function all(): Map<string, SentRecord> {
  const merged = new Map<string, SentRecord>(Object.entries(recall<Record<string, SentRecord>>(KEY) ?? {}));
  for (const [id, record] of visit) merged.set(id, record);
  return merged;
}

/** Keeps the records with the latest openedAt, and writes them to this visit and to storage. */
function write(records: Map<string, SentRecord>) {
  const kept = [...records].sort((a, b) => b[1].openedAt.localeCompare(a[1].openedAt)).slice(0, KEEP);
  visit.clear();
  for (const [id, record] of kept) visit.set(id, record);
  remember(KEY, Object.fromEntries(kept));
}

export function sentRecord(runId: string, n: number): SentRecord | undefined {
  const id = idOf(runId, n);
  return visit.get(id) ?? all().get(id);
}

/** WhatsApp was opened at `at`. An earlier markedAt is kept. */
export function recordOpened(runId: string, n: number, at: Date): SentRecord {
  const records = all();
  const id = idOf(runId, n);
  const earlier = records.get(id);
  const record: SentRecord = { openedAt: at.toISOString(), ...(earlier?.markedAt === undefined ? {} : { markedAt: earlier.markedAt }) };
  records.set(id, record);
  write(records);
  return record;
}

/** The person said the message was sent. Undefined when this browser has no record that WhatsApp was opened. */
export function markSent(runId: string, n: number, at: Date): SentRecord | undefined {
  const records = all();
  const id = idOf(runId, n);
  const earlier = records.get(id);
  if (earlier === undefined) return undefined;
  const record: SentRecord = { ...earlier, markedAt: at.toISOString() };
  records.set(id, record);
  write(records);
  return record;
}
