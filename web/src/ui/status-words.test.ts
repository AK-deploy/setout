import { describe, expect, it } from 'vitest';
import type { FindingStatus, SecondLook } from '../../../shared/findings';
import { CONFIDENCE_BAND_TEXT, SECOND_LOOK_TEXT, secondLookWords, SEVERITY_SENTENCE, STATUS_HI } from './status-words';

describe('STATUS_HI', () => {
  it('holds the six Hindi outcome words exactly', () => {
    expect(STATUS_HI).toEqual({
      as_designed: 'कोई अंतर नहीं दिखा',
      missing: 'नहीं बना',
      shifted: 'जगह से हटा',
      different: 'ड्रॉइंग से अलग',
      cannot_judge: 'तय नहीं हो सका',
      not_assessed: 'जाँचा नहीं गया',
    });
  });
});

describe('secondLookWords', () => {
  const words = (status: FindingStatus, secondLook: SecondLook) =>
    secondLookWords({ status, secondLook });

  it('gives the three pairs', () => {
    expect(words('missing', 'agreed')).toEqual(['Two looks agree', 'दोनों जाँच सहमत']);
    expect(words('cannot_judge', 'unsure')).toEqual(['Two looks disagree', 'दोनों जाँच सहमत नहीं']);
    expect(words('missing', 'none')).toEqual(['No second look', 'दूसरी जाँच नहीं हुई']);
    expect(SECOND_LOOK_TEXT.none).toEqual(['No second look', 'दूसरी जाँच नहीं हुई']);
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
