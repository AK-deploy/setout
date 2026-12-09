/** A sliding one-hour window per client address, held in memory on this instance. */
export class HourlyLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly limit: number,
    private readonly windowMs = 60 * 60 * 1000,
    private readonly now: () => number = Date.now,
  ) {}

  /** Seconds until the next use is allowed, or 0 when this use is allowed (and counted). */
  take(key: string): number {
    const t = this.now();
    const recent = (this.hits.get(key) ?? []).filter((h) => t - h < this.windowMs);
    if (recent.length >= this.limit) {
      this.hits.set(key, recent);
      return Math.max(1, Math.ceil(((recent[0] ?? t) + this.windowMs - t) / 1000));
    }
    recent.push(t);
    this.hits.set(key, recent);
    if (this.hits.size > 5000) this.sweep(t);
    return 0;
  }

  private sweep(t: number) {
    for (const [key, hits] of this.hits) {
      if (hits.every((h) => t - h >= this.windowMs)) this.hits.delete(key);
    }
  }
}

/** The calendar day in India, where the sites are: caps reset at midnight IST. */
export function indiaDay(now: Date = new Date()): string {
  return new Date(now.getTime() + 330 * 60 * 1000).toISOString().slice(0, 10);
}

/** The name of the day's counter for records stored without asking a model. */
export const STORED = 'stored';

/** What the caller is told when that counter is full. The HTTP API and the tools say the same sentence. */
export const STORED_CAP_MESSAGE = 'Today’s shared limit for saved checks and projects is used up. It resets at midnight IST.';

/**
 * Count one record that is stored without asking a model (a unit check about a pad, a unit check
 * with no model connected, a new project) against the day's shared cap. False when the cap is
 * reached: the caller then stores nothing. A check that asks the model counts as a check instead.
 */
export function takeStored(store: { take(counter: string, day: string, limit: number): Promise<boolean> }, now: Date, limit: number): Promise<boolean> {
  return store.take(STORED, indiaDay(now), limit);
}
