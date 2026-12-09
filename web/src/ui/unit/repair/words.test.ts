import { describe, expect, it } from 'vitest';
import type { Finding, SecondLook } from '../../../../../shared/findings';
import { WORDS } from '../../../../../shared/words';
import { REPAIR_WORDS, basisConfidence, decidedBy, repairedLimit, repairedRest, secondLookCell } from './words';

const finding = (over: Partial<Finding> = {}): Finding => ({ status: 'as_designed', confidence: 0.96, secondLook: 'none', ...over }) as Finding;

describe('a row says agree or disagree only when that happened', () => {
  it('says the word for agreed and disagreed', () => {
    expect(secondLookCell(finding({ secondLook: 'agreed' }))).toEqual(WORDS.agree);
    expect(secondLookCell(finding({ secondLook: 'disagreed' }))).toEqual(WORDS.disagree);
  });
  it('says nothing for every other value', () => {
    for (const v of ['unsure', 'unfinished', 'none', 'cleared', 'raised'] as SecondLook[]) expect(secondLookCell(finding({ secondLook: v }))).toBeUndefined();
  });
});

describe('the confidence line has a band and no number', () => {
  it('says the band and "seen by eye" for two looks that agree', () => {
    const line = basisConfidence(finding({ confidence: 0.96, secondLook: 'agreed' }));
    expect(line.en).toBe('Confidence high: seen by eye.');
    expect(line.hi).toBe('भरोसा ऊँचा: आँख से देखा।');
    expect(line.en).not.toMatch(/\d/);
    expect(line.hi).not.toMatch(/\d/);
  });
  it('says the same for every second look, and the old agree and disagree lines are gone', () => {
    expect(basisConfidence(finding({ confidence: 0.7, secondLook: 'disagreed' })).en).toBe('Confidence medium: seen by eye.');
    expect(REPAIR_WORDS).not.toHaveProperty('confAgree');
    expect(REPAIR_WORDS).not.toHaveProperty('confDisagree');
    expect(basisConfidence(finding({ confidence: 0.2, secondLook: 'none' })).en).toBe('Confidence low: seen by eye.');
    expect(REPAIR_WORDS.confSeen.hi).toBe('भरोसा {band}: आँख से देखा।');
  });
});

describe('one look or two', () => {
  it('says two looks for agreed and one look for none', () => {
    expect(decidedBy(finding({ secondLook: 'agreed' }))).toEqual(REPAIR_WORDS.basisTwo);
    expect(decidedBy(finding({ secondLook: 'none' }))).toEqual(REPAIR_WORDS.basisOne);
    expect(REPAIR_WORDS.basisOne.en).toBe('One look at a close-up of this element.');
  });
});

describe('the rest sentence counts the passes that need no one', () => {
  it('counts 70 of 75 when 5 are flagged', () => {
    const findings = Array.from({ length: 75 }, (_, i) => (i < 5 ? finding({ status: 'missing', confidence: 0.9 }) : finding({ confidence: 0.96 })));
    expect(repairedRest({ findings }).en).toBe('70 seen built. Position and size not checked. That is not a sign‑off.');
    expect(repairedRest({ findings }).hi).toBe('70 बने दिखे। जगह और साइज़ नहीं जाँचे गए। यह मंज़ूरी नहीं है।');
  });
  it('says the limit of the repaired build', () => {
    expect(repairedLimit).toEqual(WORDS.limitRepaired);
  });
});
