import type { Lang } from '../../../../shared/words';

/** The local calendar day as YYYY-MM-DD. */
export function localDay(at: Date = new Date()): string {
  return new Date(at.getTime() - at.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

/** The clock time for the page's language: "3:42 pm" / "दोपहर 3:42 बजे" from 15 and 42. */
export function clockOf(hours: number, minutes: number, lang: Lang): string {
  const h12 = hours % 12 || 12;
  const mm = String(minutes).padStart(2, '0');
  if (lang !== 'hi') return `${h12}:${mm} ${hours < 12 ? 'am' : 'pm'}`;
  const part = hours < 4 ? 'रात' : hours < 12 ? 'सुबह' : hours < 16 ? 'दोपहर' : hours < 20 ? 'शाम' : 'रात';
  return `${part} ${h12}:${mm} बजे`;
}

/** The clock time of a moment, in the local time of this browser. */
export function clock(at: string | Date, lang: Lang): string {
  const moment = typeof at === 'string' ? new Date(at) : at;
  return clockOf(moment.getHours(), moment.getMinutes(), lang);
}
