import type { CheckRun } from '../../../../shared/api';
import { confidenceBand, type Finding } from '../../../../shared/findings';
import { CONFIDENCE_BAND_TEXT } from '../status-words';
import type { Two } from './two';

/** The first eight characters of a check's id: how a check is named on paper. */
export function shortId(id: string): string {
  return id.slice(0, 8);
}

/** A hash shortened to its first twelve and last twelve characters with an ellipsis between; a hash of 24 characters or fewer is returned whole. */
export function hashMid(hash: string): string {
  return hash.length <= 24 ? hash : `${hash.slice(0, 12)}…${hash.slice(-12)}`;
}

/** The time of day, 24 hours, in the given time zone or the device's own. */
function clock(iso: string, timeZone?: string): string {
  return new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false, ...(timeZone ? { timeZone } : {}) });
}

/** "8 Dec 2026, 13:51" and its Hindi, with Latin digits, in the given time zone or the device's own. */
export function whenWords(iso: string, timeZone?: string): Two {
  const date = new Date(iso);
  const zone = timeZone ? { timeZone } : {};
  const en = date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', ...zone });
  const hi = date.toLocaleDateString('hi-IN-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', ...zone });
  const time = clock(iso, timeZone);
  return [`${en}, ${time}`, `${hi}, ${time}`];
}

/** How the check was made, by its source. */
export const MADE: Record<CheckRun['source'], Two> = {
  virtual: ['On the virtual site, one picture', 'बनावटी साइट पर, एक तस्वीर से'],
  live: ['Live camera', 'लाइव कैमरा'],
  upload: ['Uploaded photo', 'अपलोड की गई फ़ोटो'],
};

/** What a person decided about a finding, from the check's own decision and its time. */
export function decisionWords(f: Finding, timeZone?: string): Two {
  const d = f.decision;
  if (!d) return ['Not decided', 'फ़ैसला बाकी'];
  const time = clock(d.at, timeZone);
  return d.verdict === 'confirmed' ? [`Confirmed, ${time}`, `पुष्टि की, ${time}`] : [`False alarm, ${time}`, `ग़लत चेतावनी, ${time}`];
}

/** The band word and the model's number: "high 0.96". Nothing for a finding that was not assessed. */
export function confShort(f: Finding): Two | undefined {
  if (f.status === 'not_assessed') return undefined;
  const [en, hi] = CONFIDENCE_BAND_TEXT[confidenceBand(f.confidence)];
  const v = f.confidence.toFixed(2);
  return [`${en} ${v}`, `${hi} ${v}`];
}
