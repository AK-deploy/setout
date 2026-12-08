import { BRAND } from '../../../shared/brand';

const PREFIX = `${BRAND.slug}.`;
// The one place the product's earlier name stays in the web sources: a browser that made checks before the rename holds its session and settings under this prefix, and they are moved once to the new one.
const OLD_PREFIX = 'pramaan.';
const SESSION = 'session';

/** Reads a stored value under the new key. When only the old key holds one, it is written under the new key, the old key is removed and the value is returned: one move, never read twice. */
function read(key: string): string | null {
  const current = localStorage.getItem(PREFIX + key);
  if (current !== null) return current;
  const old = localStorage.getItem(OLD_PREFIX + key);
  if (old === null) return null;
  localStorage.setItem(PREFIX + key, old);
  localStorage.removeItem(OLD_PREFIX + key);
  return old;
}

/** A random id for this browser. There are no accounts: this id is what keeps a visitor's checks apart. */
export function sessionId(): string {
  try {
    const existing = read(SESSION);
    if (existing && /^[A-Za-z0-9_-]{16,64}$/.test(existing)) return existing;
    const fresh = crypto.randomUUID();
    localStorage.setItem(PREFIX + SESSION, fresh);
    return fresh;
  } catch {
    // Private browsing can refuse storage. A per-page id still lets one visit work.
    volatile ??= crypto.randomUUID();
    return volatile;
  }
}

let volatile: string | undefined;

export function forgetSession() {
  try {
    localStorage.removeItem(PREFIX + SESSION);
    localStorage.removeItem(OLD_PREFIX + SESSION);
  } catch {
    volatile = undefined;
  }
}

export function remember<T>(key: string, value: T) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Storage is a convenience here; losing it is not an error.
  }
}

export function forget(key: string) {
  try {
    localStorage.removeItem(PREFIX + key);
    localStorage.removeItem(OLD_PREFIX + key);
  } catch {
    // Nothing was stored, so there is nothing to forget.
  }
}

export function recall<T>(key: string): T | undefined {
  try {
    const raw = read(key);
    return raw ? (JSON.parse(raw) as T) : undefined;
  } catch {
    return undefined;
  }
}
