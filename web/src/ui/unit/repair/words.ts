import type { CheckRun } from '../../../../../shared/api';
import { confidenceBand, countFindings, type Finding } from '../../../../../shared/findings';
import { looksOf } from '../../../../../shared/repair';
import { fill, WORDS, type Pair } from '../../../../../shared/words';
import { CONFIDENCE_BAND_TEXT } from '../../status-words';

/**
 * The sentences of the repaired build that only the repaired result screens say. The rest of the repaired vocabulary
 * (the rest sentence, "Seen built", the pass sentences, agree and disagree, the limit) is in shared/words.ts.
 * Hindi marked "new" has not been read by a native reviewer.
 */
export const REPAIR_WORDS = {
  confAgree: { en: 'Confidence {band}: seen by eye, two looks agree.', hi: 'भरोसा {band}: आँख से देखा, दोनों जाँच सहमत।' }, // new
  confDisagree: { en: 'Confidence {band}: seen by eye, two looks disagree.', hi: 'भरोसा {band}: आँख से देखा, दोनों जाँच सहमत नहीं।' }, // new
  confSeen: { en: 'Confidence {band}: seen by eye.', hi: 'भरोसा {band}: आँख से देखा।' }, // new
  basisTwo: {
    en: 'Two looks at a close-up of this element. Code does not measure position or size from a photo.',
    hi: 'इस एलिमेंट के क्लोज़-अप पर दो जाँच। कोड फ़ोटो से जगह या साइज़ नहीं नापता।',
  }, // new
  basisOne: { en: 'One look at a close-up of this element.', hi: 'इस एलिमेंट के क्लोज़-अप पर एक जाँच।' }, // new
} as const satisfies Record<string, Pair>;

/** A pair with its {names} filled in both languages. */
function filled(pair: Pair, vars: (lang: 'en' | 'hi') => Record<string, string | number>): Pair {
  return { en: fill(pair.en, vars('en')), hi: fill(pair.hi, vars('hi')) };
}

/** What a repaired check says about the rest: the passes that need no one, "seen built", not signed off. */
export function repairedRest(run: Pick<CheckRun, 'findings'>): Pair {
  const n = countFindings(run.findings).noDifference;
  return filled(WORDS.restRepaired, () => ({ n }));
}

/** The word in the second-look cell of a row: "agree" or "disagree", and nothing for every other value. */
export function secondLookCell(f: Pick<Finding, 'secondLook'>): Pair | undefined {
  if (f.secondLook === 'agreed') return WORDS.agree;
  if (f.secondLook === 'disagreed') return WORDS.disagree;
  return undefined;
}

/** The confidence line of a finding: the band word, never the number, and what the looks did. */
export function basisConfidence(f: Pick<Finding, 'confidence' | 'secondLook'>): Pair {
  const line = f.secondLook === 'agreed' ? REPAIR_WORDS.confAgree : f.secondLook === 'disagreed' ? REPAIR_WORDS.confDisagree : REPAIR_WORDS.confSeen;
  const [en, hi] = CONFIDENCE_BAND_TEXT[confidenceBand(f.confidence)];
  return filled(line, (lang) => ({ band: lang === 'hi' ? hi : en }));
}

/** What a finding rests on: two looks, or one, at a close-up. */
export function decidedBy(f: Pick<Finding, 'status' | 'secondLook'>): Pair {
  return looksOf(f) === 2 ? REPAIR_WORDS.basisTwo : REPAIR_WORDS.basisOne;
}

/** The limit line of a repaired check, for the `extra` lines of the figure. */
export const repairedLimit: Pair = WORDS.limitRepaired;
