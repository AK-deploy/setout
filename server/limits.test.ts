import { describe, expect, it } from 'vitest';
import { HourlyLimiter, STORED, STORED_CAP_MESSAGE, indiaDay, takeStored } from './limits.js';
import { MemoryStore } from './store.js';

describe('the day’s cap on records stored without asking a model', () => {
  it('counts each one on the India day, and refuses when the cap is reached', async () => {
    const store = new MemoryStore();
    // 19:00 UTC on 9 Dec is 00:30 on 10 Dec in India.
    const now = new Date('2026-12-09T19:00:00.000Z');
    expect(indiaDay(now)).toBe('2026-12-10');
    expect(await takeStored(store, now, 2)).toBe(true);
    expect(await takeStored(store, now, 2)).toBe(true);
    expect(await takeStored(store, now, 2)).toBe(false);
    expect(await store.used(STORED, '2026-12-10')).toBe(2);
    expect(await store.used(STORED, '2026-12-09')).toBe(0);
    // The day's checks are another counter.
    expect(await store.used('checks', '2026-12-10')).toBe(0);
  });

  it('starts again the next India day', async () => {
    const store = new MemoryStore();
    expect(await takeStored(store, new Date('2026-12-09T10:00:00.000Z'), 1)).toBe(true);
    expect(await takeStored(store, new Date('2026-12-09T10:00:01.000Z'), 1)).toBe(false);
    expect(await takeStored(store, new Date('2026-12-09T18:30:00.000Z'), 1)).toBe(true);
  });

  it('says one sentence, with when it resets', () => {
    expect(STORED_CAP_MESSAGE).toBe('Today’s shared limit for saved checks and projects is used up. It resets at midnight IST.');
  });
});

describe('HourlyLimiter', () => {
  it('allows the limit, then says how many seconds to wait, and allows again after the window', () => {
    let t = 0;
    const limiter = new HourlyLimiter(2, 1000, () => t);
    expect(limiter.take('a')).toBe(0);
    expect(limiter.take('a')).toBe(0);
    expect(limiter.take('a')).toBe(1);
    expect(limiter.take('b')).toBe(0);
    t = 1001;
    expect(limiter.take('a')).toBe(0);
  });
});
