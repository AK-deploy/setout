import type { Lang } from '../../../../shared/words';

/** The browser's local time as "3:42 pm", the same Latin form in both languages. */
export function clock(iso: string): string {
  const d = new Date(iso);
  const h = d.getHours();
  return `${((h + 11) % 12) + 1}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

function month(d: Date, lang: Lang): string {
  return d.toLocaleDateString(lang === 'hi' ? 'hi-IN-u-nu-latn' : 'en-IN', { month: lang === 'hi' ? 'long' : 'short' });
}

/** "Today 4:10 pm" on the same local day, else "7 Dec 4:10 pm". */
export function whenShort(iso: string, lang: Lang, now: Date = new Date()): string {
  const d = new Date(iso);
  const sameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
  if (sameDay) return `${lang === 'hi' ? 'आज' : 'Today'} ${clock(iso)}`;
  return `${d.getDate()} ${month(d, lang)} ${clock(iso)}`;
}

/** "8 Dec 2026, 1:51 pm". */
export function whenFull(iso: string, lang: Lang): string {
  const d = new Date(iso);
  return `${d.getDate()} ${month(d, lang)} ${d.getFullYear()}, ${clock(iso)}`;
}

/** A hash shortened to its first and last eight characters. */
export function shortHash(h: string): string {
  return h.length > 20 ? `${h.slice(0, 8)}…${h.slice(-8)}` : h;
}

/** A normalised box (left, top, right, bottom) as whole pixels of a picture. */
export function regionPx(box: readonly [number, number, number, number], width: number, height: number): { x0: number; y0: number; x1: number; y1: number } {
  return { x0: Math.round(box[0] * width), y0: Math.round(box[1] * height), x1: Math.round(box[2] * width), y1: Math.round(box[3] * height) };
}
