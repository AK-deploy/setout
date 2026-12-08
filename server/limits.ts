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
