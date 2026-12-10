import { describe, expect, it } from 'vitest';
import { DEMO_DEFECTS } from '../../../../shared/demo';
import { HANDOFF_REASON, type Finding } from '../../../../shared/findings';
import { fill } from '../../../../shared/words';
import { assess } from '../../../../shared/severity';
import { ELEMENT_KINDS } from '../../../../shared/types';
import { FINDING_STATUSES } from '../../../../shared/findings';
import { CODE_TABLE_HI, STORY_HI, checksTop, codeTableText, decidedWords, reasonText, scoreLine, storyText, type Say } from './text';
import * as words from './text';

const en: Say = (a) => a;
const hi: Say = (_a, b) => b;
const at = (h: number, m: number, day = 8) => new Date(2026, 11, day, h, m).toISOString();

describe('scoreLine', () => {
  const tally = { planted: 8, caught: 5, missed: 3, nj: 0, fa: 0 };
  it('says the sum with its denominator', () => {
    expect(words.scoreLine(tally, en)).toBe('8 defects were planted in this view: 5 caught, 3 missed, 0 not judged, 0 false alarms.');
    expect(scoreLine(tally, hi).startsWith('इस दृश्य में 8')).toBe(true);
  });
});

describe('decided', () => {
  const now = new Date(2026, 11, 8, 18, 0);
  it('says the clock for a confirmation made today, in both languages', () => {
    const d = { verdict: 'confirmed' as const, at: at(15, 42) };
    expect(decidedWords(d, en, now)).toBe('Confirmed 3:42 pm');
    expect(decidedWords(d, hi, now)).toBe('पुष्टि हुई, 3:42 pm');
  });
  it('says the day for one made earlier', () => {
    const d = { verdict: 'confirmed' as const, at: at(16, 10, 7) };
    expect(decidedWords(d, en, now)).toBe('Confirmed 7 Dec 4:10 pm');
    expect(decidedWords(d, hi, now)).toMatch(/^पुष्टि हुई, 7 .+ 4:10 pm$/);
  });
  it('says what a dismissal did and never who decided', () => {
    const d = { verdict: 'dismissed' as const, at: at(15, 42) };
    expect(decidedWords(d, en, now)).toBe('False alarm, off the day report');
    expect(decidedWords(d, hi, now)).toBe('ग़लत चेतावनी, रिपोर्ट से बाहर');
    for (const say of [en, hi]) {
      for (const verdict of ['confirmed', 'dismissed'] as const) {
        const line = decidedWords({ verdict, at: at(15, 42) }, say, now);
        expect(line).not.toMatch(/\byou\b/i);
        expect(line).not.toContain('आपने');
      }
    }
  });
});

describe('one check', () => {
  it('takes the singular by grammar in English only', () => {
    expect(checksTop(1, 1, en)).toBe('1 check on this phone. 1 finding still to decide.');
    expect(checksTop(3, 3, en)).toBe('3 checks on this phone. 3 findings still to decide.');
    expect(checksTop(1, 3, hi)).toBe('इस फ़ोन पर 1 जाँच। 3 पर फ़ैसला बाकी।');
  });
  it('takes the singular in the three not-covered notes', () => {
    expect(words.notCovered(1, en)).toContain('1 more planted defect is in view');
    expect(words.notCovered(1, en)).toContain('the scope and floor it is in.');
    expect(words.notCovered(2, en)).toContain('2 more planted defects are in view');
    expect(words.notCovered(2, en)).toContain('the scope and floor they are in.');
    expect(words.hiddenNote(1, en)).toBe('1 element is in view but mostly hidden behind others from this spot, so it was not judged. Check it from a spot that shows it.');
    expect(words.hiddenNote(4, en)).toContain('4 elements are in view');
    expect(words.leftOutNote(1, en)).toBe('1 small or distant element in view did not fit in this check. Move closer or narrow the scope to cover it.');
    expect(words.leftOutNote(2, en)).toContain('2 small or distant elements');
  });
});

describe('the sentences with figures', () => {
  it('fills them in both languages', () => {
    expect(words.picAlt('P1 front, left corner', 0, en)).toBe('The block seen from P1 front, left corner. Nothing is ringed.');
    expect(words.picAlt('P1', 5, en)).toBe('The block seen from P1. The 5 that need a person are ringed and numbered.');
    expect(words.picAlt('P1', 5, hi)).toBe('P1 से ब्लॉक। जिन 5 को इंसान देखे, उन पर घेरा और नंबर है।');
    expect(words.regionWords({ x0: 887, y0: 371, x1: 913, y1: 433 }, en)).toBe('887, 371 to 913, 433 px');
    expect(words.regionFractions([0.554375, 0.309167, 0.570625, 0.360833], en)).toBe('x 0.554 to 0.571, y 0.309 to 0.361');
    expect(words.placementWords({ mm: 120, d: '2.4', cm: 8, m: 5 }, en)).toBe('One 120 mm code seen from 2.4 m. Outlines about 8 cm off at 5 m.');
    expect(words.tokensWords(12345, 678, en)).toBe('12,345 in, 678 out');
    expect(words.ofWords(2, 9, hi)).toBe('9 में से 2');
    expect(words.rowCount(3, 1, en)).toBe('3 need a person, 1 decided');
    expect(words.nextWords(2, en)).toBe('Next: 2');
    expect(words.thumbAlt('P1', hi)).toBe('P1 से तस्वीर');
    expect(words.sourceWords('upload', en)).toBe('Uploaded photo');
    expect(words.sourceWords('virtual', hi)).toBe('वर्चुअल साइट');
    expect(words.madeWords('live', en)).toBe('live');
    expect(words.byKindWords(70, (pair, vars) => fill(pair.en, vars ?? {}))).toBe('70 seen built');
  });
  it('passes the fixed vocabulary through', () => {
    const seventyFive = [
      ...Array.from({ length: 70 }, (_, i) => ({ n: i + 1, status: 'as_designed', confidence: 0.95 })),
      ...Array.from({ length: 5 }, (_, i) => ({ n: 71 + i, status: 'missing', confidence: 0.96 })),
    ] as unknown as Finding[];
    expect(words.restWords({ findings: seventyFive }, (pair) => pair.en)).toBe('70 seen built. Position and size not checked.');
    expect(words.restWords({ findings: seventyFive }, (pair) => pair.hi)).toBe('70 बने दिखे। जगह और साइज़ नहीं जाँचे गए।');
    expect(words.needWords(1, 12, 'en')).toBe('1 of 12 needs a person');
  });
});

describe('rule table', () => {
  it('gives the Hindi on a Hindi page, with no lang', () => {
    expect(codeTableText('IS 456:2000 (plain and reinforced concrete)', 'hi')).toEqual({ text: 'IS 456:2000 (सादा और रीइनफ़ोर्स्ड कंक्रीट)' });
  });
  it('gives the Hindi of the guardrail reason, with no lang', () => {
    expect(codeTableText('Edge protection keeps people from falling off the working slab.', 'hi')).toEqual({ text: 'किनारे की रेलिंग लोगों को काम वाली स्लैब से गिरने से बचाती है।' });
  });
  it('keeps a sentence it does not hold, marked English', () => {
    expect(codeTableText('Something the table does not hold.', 'hi')).toEqual({ text: 'Something the table does not hold.', lang: 'en' });
    expect(codeTableText('toString', 'hi')).toEqual({ text: 'toString', lang: 'en' });
  });
  it('never sets lang on an English page', () => {
    for (const key of [...Object.keys(CODE_TABLE_HI), 'anything']) expect(codeTableText(key, 'en')).toEqual({ text: key });
  });
  it('holds only sentences shared/severity.ts writes', () => {
    const written = new Set<string>();
    for (const kind of ELEMENT_KINDS) {
      for (const status of FINDING_STATUSES) {
        const a = assess(kind, status);
        for (const s of [a.why, ...a.reference.split('; ')]) if (s) written.add(s);
        // A cannot_judge reason is the kind's own sentence with one more after it.
        const own = a.why.split(' The photo did not show it clearly enough to judge.')[0];
        if (own) written.add(own);
      }
    }
    for (const key of Object.keys(CODE_TABLE_HI)) expect(written.has(key), key).toBe(true);
    expect(Object.keys(CODE_TABLE_HI)).toHaveLength(7);
  });
});

describe('stories', () => {
  it('holds only elements that have a planted defect', () => {
    const ids = new Set(DEMO_DEFECTS.map((d) => d.elementId));
    for (const key of Object.keys(STORY_HI)) expect(ids.has(key), key).toBe(true);
    expect(Object.keys(STORY_HI)).toHaveLength(8);
  });
  it('gives the English marked en for a defect with no Hindi', () => {
    const d05 = DEMO_DEFECTS.find((d) => d.id === 'D05')!;
    expect(storyText(d05, 'hi')).toEqual({ text: d05.story, lang: 'en' });
    expect(storyText(d05, 'en')).toEqual({ text: d05.story });
    const d01 = DEMO_DEFECTS.find((d) => d.id === 'D01')!;
    expect(storyText(d01, 'hi')).toEqual({ text: STORY_HI['COL-S2-B3'] });
  });
});

describe('reason', () => {
  it('gives the English, marked en in Hindi, where no Hindi exists', () => {
    const f = { status: 'cannot_judge' as const, confidence: 0.4, secondLook: 'unsure' as const };
    expect(reasonText(f, 'en')).toEqual({ text: HANDOFF_REASON.looks_not_settled });
    expect(reasonText(f, 'hi')).toEqual({ text: HANDOFF_REASON.looks_not_settled, lang: 'en' });
  });
  it('is nothing where the other lines already say it', () => {
    expect(reasonText({ status: 'missing', confidence: 0.95, secondLook: 'agreed' }, 'en')).toBeUndefined();
  });
});

describe('Latin digits, no middle dot', () => {
  it('holds none of them in the two tables', () => {
    for (const text of [...Object.values(CODE_TABLE_HI), ...Object.values(STORY_HI)]) {
      expect(text).not.toMatch(/[०-९]/);
      expect(text).not.toMatch(/[·•∙⋅]/);
      expect(text).not.toMatch(/[←-⇿⟰-⟿⤀-⥿›»‹«➔➜]/);
    }
  });
});
