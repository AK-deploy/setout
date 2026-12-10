/**
 * The words of the result sheet (S3), of a finding's sheet (S4) and of the Details sheet that the fixed vocabulary and
 * status-words.ts do not hold, as the redesign writes them (SPEC section 3). Each function takes `t` (the `t` of useT) last and
 * says its words in one t(en, hi) call.
 */

import type { Lang } from '../../../../shared/words';
import type { Say } from './text';

export function needParts(n: number, total: number, t: Say): { of: string; need: string; name: string } {
  return {
    of: t(`of ${total}`, `${total} में से`),
    need: n === 1 ? t('needs a person', 'ख़ुद देखें') : t('need a person', 'ख़ुद देखें'),
    name: n === 1 ? t(`1 of ${total} needs a person`, `${total} में से 1 ख़ुद देखें`) : t(`${n} of ${total} need a person`, `${total} में से ${n} ख़ुद देखें`),
  };
}

export const seenWords = (t: Say) => t('seen built', 'बने दिखे');
export const seenName = (t: Say) => t('Seen built. Position and size not checked.', 'बना दिखा। जगह और साइज़ की जाँच नहीं हुई।');
export const notAssessedWords = (t: Say) => t('not assessed', 'जाँचे नहीं गए');
export const detailsWord = (t: Say) => t('Details', 'ब्योरा');
export const startWith = (t: Say) => t('Start with', 'शुरू करें');
export const nextWord = (t: Say) => t('Next', 'अगला');
export const confirmedStamp = (t: Say) => t('Confirmed', 'पुष्टि हुई');
export const pictureLabel = (t: Say) => t('Picture', 'तस्वीर');
export const findingsLabel = (t: Say) => t('Findings', 'नतीजे');
export const severityWord = (t: Say) => t('severity', 'गंभीरता');
export const findingMark = (n: number, t: Say) => t(`Finding ${n}`, `नतीजा ${n}`);
export const viewMark = (id: string, t: Say) => t(`View ${id}`, `व्यू ${id}`);
export const personDecided = (t: Say) => t('A person decided', 'इंसान का फ़ैसला');

export function planName(what: string, view: string | undefined, t: Say): string {
  return view ? t(`Key plan: ${what}, seen from ${view}`, `की प्लान: ${what}, ${view} से`) : t(`Key plan: ${what}`, `की प्लान: ${what}`);
}

/** The name a screen reader hears for a plate: '19, Column B3, second floor, not built'. */
export function plateName(n: number, what: string, where: string, status: string, lang: Lang): string {
  return [String(n), what, where, lang === 'en' ? status.toLowerCase() : status].filter((part) => part !== '').join(', ');
}
