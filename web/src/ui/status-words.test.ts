import { describe, expect, it } from 'vitest';
import { HANDOFF_REASON, type FindingStatus, type SecondLook } from '../../../shared/findings';
import { WORDS } from '../../../shared/words';
import { CONFIDENCE_BAND_TEXT, HANDOFF_REASON_HI, SECOND_LOOK_TEXT, secondLookWords, SEVERITY_SENTENCE, SEVERITY_WORD, STATUS_HI } from './status-words';

describe('STATUS_HI', () => {
  it('holds the six Hindi outcome words exactly', () => {
    expect(STATUS_HI).toEqual({
      as_designed: 'बना दिखा',
      missing: 'नहीं बना',
      shifted: 'जगह से हटा',
      different: 'ड्रॉइंग से अलग',
      cannot_judge: 'तय नहीं हो सका',
      not_assessed: 'जाँचा नहीं गया',
    });
  });

  it('keeps the pass word equal to the vocabulary', () => {
    expect(STATUS_HI.as_designed).toBe(WORDS.seenBuilt.hi);
  });
});

describe('secondLookWords', () => {
  const words = (status: FindingStatus, secondLook: SecondLook) =>
    secondLookWords({ status, secondLook });

  it('gives the three pairs', () => {
    expect(words('missing', 'agreed')).toEqual(['Two looks agree', 'दोनों जाँच सहमत']);
    expect(words('cannot_judge', 'disagreed')).toEqual(['Two looks disagree', 'दोनों जाँच सहमत नहीं']);
    expect(words('missing', 'none')).toEqual(['No second look', 'दूसरी जाँच नहीं हुई']);
    expect(SECOND_LOOK_TEXT.none).toEqual(['No second look', 'दूसरी जाँच नहीं हुई']);
  });

  it('says "Two looks disagree" only when the looks disagreed', () => {
    for (const look of ['unfinished', 'unsure'] as const) {
      const w = words('cannot_judge', look);
      expect(w).toEqual([HANDOFF_REASON.looks_not_settled, HANDOFF_REASON.looks_not_settled]);
      expect(w?.join(' ')).not.toContain('Two looks disagree');
    }
  });

  it('gives nothing where the wording files hold no words', () => {
    expect(words('as_designed', 'none')).toBeUndefined();
    expect(words('missing', 'raised')).toBeUndefined();
    expect(words('as_designed', 'cleared')).toBeUndefined();
  });
});

describe('severity and confidence words', () => {
  it('holds the severity sentences', () => {
    expect(SEVERITY_SENTENCE).toEqual({
      high: ['High severity.', 'गंभीर।'],
      medium: ['Medium severity.', 'मध्यम गंभीरता।'],
      low: ['Low severity.', 'कम गंभीरता।'],
    });
  });

  it('holds the confidence band words', () => {
    expect(CONFIDENCE_BAND_TEXT).toEqual({
      high: ['high', 'ऊँचा'],
      medium: ['medium', 'मध्यम'],
      low: ['low', 'कम'],
    });
  });
});

describe('HANDOFF_REASON_HI', () => {
  it('has exactly the two keys that have Hindi in the wording files', () => {
    expect(Object.keys(HANDOFF_REASON_HI).sort()).toEqual(['one_look_sure', 'one_look_unsure']);
    expect(HANDOFF_REASON_HI.one_look_sure).toBe('एक जाँच में अंतर दिखा। दूसरी जाँच नहीं हुई। फ़ोटो से की गई जाँच इसे नाप नहीं सकती।');
    expect(HANDOFF_REASON_HI.one_look_unsure).toBe('एक जाँच में अंतर दिखा, पर ऊँचे भरोसे के साथ नहीं। दूसरी जाँच नहीं हुई।');
  });
});

describe('SEVERITY_WORD', () => {
  it('the one word of a severity', () => {
    expect(SEVERITY_WORD).toEqual({ high: ['Serious', 'गंभीर'], medium: ['Moderate', 'मध्यम'], low: ['Minor', 'मामूली'] });
    for (const [en] of Object.values(SEVERITY_WORD)) expect(['High', 'Medium', 'Low']).not.toContain(en);
  });
});
