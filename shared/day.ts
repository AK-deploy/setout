/** True when the text is a day the calendar has, written YYYY-MM-DD. 2026-02-31 and 2026-13-45 are not. */
export function isRealDay(day: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (m === null) return false;
  const [year, month, date] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (month < 1 || month > 12) return false;
  const when = new Date(Date.UTC(year, month - 1, date));
  // Date.UTC maps years 0 to 99 to 1900 to 1999, so the year is set on its own.
  when.setUTCFullYear(year);
  return when.getUTCFullYear() === year && when.getUTCMonth() === month - 1 && when.getUTCDate() === date;
}
