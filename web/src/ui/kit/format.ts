export function rupees(value: number): string {
  return `₹${value < 10 ? value.toFixed(2) : Math.round(value).toLocaleString('en-IN')}`;
}

/** Whole seconds, for a time the person waited. */
export function seconds(ms: number): string {
  return `${Math.round(ms / 1000)} s`;
}

/** A level, the one format everywhere: sign, then three decimals ("+6.450", "+0.450", "-0.150"). */
export function level(m: number): string {
  return (m < 0 ? '-' : '+') + Math.abs(m).toFixed(3);
}
