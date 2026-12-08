import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { forget, recall, remember, sessionId } from './session';

/** A small in-memory localStorage: the unit tests run in node, which has none. */
class MemoryStorage {
  private items = new Map<string, string>();
  get length() {
    return this.items.size;
  }
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.items.set(key, String(value));
  }
  removeItem(key: string) {
    this.items.delete(key);
  }
  keys() {
    return [...this.items.keys()].sort();
  }
}

const target = globalThis as unknown as { localStorage?: unknown };
let before: unknown;
let storage: MemoryStorage;

beforeEach(() => {
  before = target.localStorage;
  storage = new MemoryStorage();
  target.localStorage = storage;
});

afterEach(() => {
  if (before === undefined) delete target.localStorage;
  else target.localStorage = before;
});

describe('the browser storage keys', () => {
  it('an old session is carried over', () => {
    const old = 'a1b2c3d4e5f6a7b8c9d0';
    storage.setItem('pramaan.session', old);
    expect(sessionId()).toBe(old);
    expect(storage.getItem('setout.session')).toBe(old);
    expect(storage.getItem('pramaan.session')).toBeNull();
    expect(sessionId()).toBe(old);
  });

  it('a new browser starts under the new key', () => {
    const id = sessionId();
    expect(id).toMatch(/^[A-Za-z0-9_-]{16,64}$/);
    expect(storage.keys()).toEqual(['setout.session']);
    expect(storage.getItem('setout.session')).toBe(id);
  });

  it('remember and recall use the new key and carry an old value over once', () => {
    remember('lang', 'hi');
    expect(storage.getItem('setout.lang')).toBe('"hi"');
    expect(storage.getItem('pramaan.lang')).toBeNull();

    const old = new MemoryStorage();
    target.localStorage = old;
    old.setItem('pramaan.lang', '"hi"');
    expect(recall<string>('lang')).toBe('hi');
    expect(old.getItem('pramaan.lang')).toBeNull();
    expect(old.getItem('setout.lang')).toBe('"hi"');

    old.setItem('pramaan.lang', '"en"');
    forget('lang');
    expect(old.keys()).toEqual([]);
  });
});
