import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { forgetJob, heldJobs, ownProjects, rememberJob, rememberProject } from './project';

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

const ids = (list: { id: string }[]) => list.map((j) => j.id);

describe('the jobs this phone holds', () => {
  it('a first visit holds nothing', () => {
    expect(heldJobs()).toEqual([]);
  });

  it('the job opened last goes first, each once', () => {
    rememberJob({ id: 'a', name: 'A' });
    rememberJob({ id: 'b', name: 'B' });
    rememberJob({ id: 'a', name: 'A' });
    expect(ids(heldJobs())).toEqual(['a', 'b']);
    for (let i = 0; i < 25; i++) rememberJob({ id: `j${i}`, name: `J${i}` });
    const held = heldJobs();
    expect(held).toHaveLength(20);
    expect(held[0]!.id).toBe('j24');
    expect(held[19]!.id).toBe('j5');
  });

  it('a project made here is held too, after the opened ones', () => {
    rememberProject({ id: 'mine', name: 'Mine' });
    rememberJob({ id: 'a', name: 'A' });
    expect(ids(heldJobs())).toEqual(['a', 'mine']);
    rememberJob({ id: 'mine', name: 'Mine' });
    expect(ids(heldJobs())).toEqual(['mine', 'a']);
  });

  it('a job the server no longer has is dropped from both lists', () => {
    rememberProject({ id: 'mine', name: 'Mine' });
    rememberJob({ id: 'mine', name: 'Mine' });
    rememberJob({ id: 'a', name: 'A' });
    forgetJob('mine');
    expect(ids(heldJobs())).toEqual(['a']);
    expect(ownProjects()).toEqual([]);
  });

  it('a stored value of another shape gives nothing', () => {
    rememberProject({ id: 'mine', name: 'Mine' });
    storage.setItem('jobs', JSON.stringify('x'));
    expect(heldJobs()).toEqual(ownProjects());
    storage.setItem('jobs', JSON.stringify([1, 2, 3]));
    expect(heldJobs()).toEqual(ownProjects());
  });
});
