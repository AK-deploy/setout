/**
 * The One Euro filter (Casiez, Roussel and Vogel, 2012): a low-pass filter whose cut-off rises
 * with speed, so a still value is steady and a moving one does not lag.
 */
export class OneEuro {
  private x: number | undefined;
  private dx = 0;
  private last: number | undefined;

  constructor(
    private readonly minCutoff = 1.0,
    private readonly beta = 0.02,
    private readonly dCutoff = 1.0,
  ) {}

  private static alpha(cutoff: number, dt: number): number {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  }

  /** Filter one sample taken at time `t` seconds. */
  filter(value: number, t: number): number {
    if (this.x === undefined || this.last === undefined) {
      this.x = value;
      this.last = t;
      return value;
    }
    const dt = Math.max(1e-3, t - this.last);
    this.last = t;
    const rate = (value - this.x) / dt;
    this.dx += OneEuro.alpha(this.dCutoff, dt) * (rate - this.dx);
    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx);
    this.x += OneEuro.alpha(cutoff, dt) * (value - this.x);
    return this.x;
  }

  reset() {
    this.x = undefined;
    this.last = undefined;
    this.dx = 0;
  }
}

export class OneEuro3 {
  private readonly axes: [OneEuro, OneEuro, OneEuro];

  constructor(minCutoff = 1.0, beta = 0.02) {
    this.axes = [new OneEuro(minCutoff, beta), new OneEuro(minCutoff, beta), new OneEuro(minCutoff, beta)];
  }

  filter(v: [number, number, number], t: number): [number, number, number] {
    return [this.axes[0].filter(v[0], t), this.axes[1].filter(v[1], t), this.axes[2].filter(v[2], t)];
  }

  reset() {
    for (const a of this.axes) a.reset();
  }
}
