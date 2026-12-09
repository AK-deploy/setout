import type { Health } from '../../../../shared/api';
import type { Two } from './two';

/**
 * How the settings page names the model's provider. The names come from what the server reports: nothing is named
 * unless the server named it. With no provider stated, the words stay general ("the model's provider") and are used
 * only when a model is connected.
 */
export function providerNames(provider: Health['provider']): { api: Two; who: Two } {
  if (provider === 'gemini') return { api: ['Google’s Gemini API', 'Google के Gemini API'], who: ['Google', 'Google'] };
  if (provider === 'anthropic') return { api: ['Anthropic’s Claude API', 'Anthropic के Claude API'], who: ['Anthropic', 'Anthropic'] };
  return { api: ['the model’s provider', 'मॉडल के प्रोवाइडर'], who: ['The provider', 'प्रोवाइडर'] };
}

/** A count said in words, in both languages: "1 check", "3 checks"; "1 issue", "0 issues". */
export function countPhrase(n: number, what: 'check' | 'issue'): Two {
  if (what === 'check') return n === 1 ? ['1 check', '1 जाँच'] : [`${n} checks`, `${n} जाँचें`];
  return n === 1 ? ['1 issue', '1 इश्यू'] : [`${n} issues`, `${n} इश्यू`];
}

/**
 * How long a project you created is kept, with the number of days the server reports. A project goes when it was made
 * more than that many days ago and no check has been made with it since (server/store.ts, `purge`). The Hindi is new
 * and has not been read by a native reviewer.
 */
export function projectsKept(days: number): Two {
  return [`A project is deleted ${days} days after it was made or last used for a check.`, `प्रोजेक्ट बनने या उससे आख़िरी जाँच होने के ${days} दिन बाद हटा दिया जाता है।`];
}
