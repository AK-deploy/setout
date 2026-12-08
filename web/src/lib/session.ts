const KEY = 'pramaan.session';

/** A random id for this browser. There are no accounts: this id is what keeps a visitor's checks apart. */
export function sessionId(): string {
  try {
    const existing = localStorage.getItem(KEY);
    if (existing && /^[A-Za-z0-9_-]{16,64}$/.test(existing)) return existing;
    const fresh = crypto.randomUUID();
    localStorage.setItem(KEY, fresh);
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
    localStorage.removeItem(KEY);
  } catch {
    volatile = undefined;
  }
}

export function remember<T>(key: string, value: T) {
  try {
    localStorage.setItem(`pramaan.${key}`, JSON.stringify(value));
  } catch {
    // Storage is a convenience here; losing it is not an error.
  }
}

export function forget(key: string) {
  try {
    localStorage.removeItem(`pramaan.${key}`);
  } catch {
    // Nothing was stored, so there is nothing to forget.
  }
}

export function recall<T>(key: string): T | undefined {
  try {
    const raw = localStorage.getItem(`pramaan.${key}`);
    return raw ? (JSON.parse(raw) as T) : undefined;
  } catch {
    return undefined;
  }
}
