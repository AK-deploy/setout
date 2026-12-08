import { describe, expect, it } from 'vitest';
import { STATUS_LABEL } from './findings.js';
import {
  MESSAGE_WORDS,
  confirmedState,
  countLine,
  endSentence,
  findingLine,
  findingTitle,
  limitsLine,
  messageDate,
  passLine,
  shortCheckId,
  simulatedLine,
  standards,
  unsureLine,
} from './messages.js';

const missingB3 = { kind: 'column', label: 'Column B3 · second floor', status: 'missing' } as const;

describe('message wording', () => {
  it("the fixed lines are the wording file's", () => {
    expect(MESSAGE_WORDS.en).toEqual({
      stop: '.',
      siteCheck: '{name} site check. {project}, {date}.',
      dayReport: '{name} site check, day report. {project}, {date}.',
      standard: 'Standard: ',
      confirmed: 'Confirmed by a person.',
      notConfirmed: 'Not yet confirmed by a person.',
      todo: 'To do: ',
      assign: 'Assign to: ',
      safety: 'Safety: {n}',
      differences: 'Differences: {n}',
      checked: '{n} elements checked.',
      unsure: 'Cannot judge: {c}. Not assessed: {n}.',
      pass: 'No difference seen: {n}. That is not a sign‑off.',
      passBuilt: 'Seen built: {n}. Position and size not checked.',
      confirmOnSite: 'Confirm on site.',
      check: 'Check {id}',
      severity: { high: 'High severity', medium: 'Medium severity', low: 'Low severity' },
      finding: {
        as_designed: 'No difference seen',
        missing: 'Not built',
        shifted: 'Out of position',
        different: 'Differs from the drawing',
        cannot_judge: 'Cannot judge',
        not_assessed: 'Not assessed',
      },
    });
    expect(MESSAGE_WORDS.en.finding).toBe(STATUS_LABEL);
    expect(MESSAGE_WORDS.hi).toEqual({
      stop: '।',
      siteCheck: '{name} साइट जाँच। {project}, {date}।',
      dayReport: '{name} साइट जाँच, दिन की रिपोर्ट। {project}, {date}।',
      standard: 'स्टैंडर्ड: ',
      confirmed: 'इंसान ने पुष्टि की।',
      notConfirmed: 'इंसान ने अभी पुष्टि नहीं की।',
      todo: 'करना है: ',
      assign: 'किसे सौंपें: ',
      safety: 'सेफ़्टी: {n}',
      differences: 'अंतर: {n}',
      checked: '{n} एलिमेंट जाँचे गए।',
      unsure: 'तय नहीं हो सका: {c}। जाँचा नहीं गया: {n}।',
      pass: 'कोई अंतर नहीं दिखा: {n}। यह मंज़ूरी नहीं है।',
      passBuilt: 'बना हुआ दिखा: {n}। जगह और साइज़ नहीं जाँचे गए।',
      confirmOnSite: 'साइट पर पुष्टि करें।',
      check: 'जाँच {id}',
      severity: { high: 'गंभीर', medium: 'मध्यम गंभीरता', low: 'कम गंभीरता' },
      finding: {
        as_designed: 'कोई अंतर नहीं दिखा',
        missing: 'नहीं बना',
        shifted: 'जगह से हटा',
        different: 'ड्रॉइंग से अलग',
        cannot_judge: 'तय नहीं हो सका',
        not_assessed: 'जाँचा नहीं गया',
      },
    });
  });

  it('sign-off never breaks', () => {
    expect(MESSAGE_WORDS.en.pass).toContain('sign‑off');
    expect(MESSAGE_WORDS.en.pass).not.toContain('sign-off');
  });

  it('dates', () => {
    expect(messageDate('2026-12-08', 'en')).toBe('8 Dec 2026');
    expect(messageDate('2026-12-08', 'hi')).toBe('8 दिसंबर 2026');
    expect(messageDate('2026-09-03', 'en')).toBe('3 Sep 2026');
    expect(() => messageDate('8 Dec', 'en')).toThrow();
    expect(() => messageDate('2026-13-01', 'en')).toThrow();
  });

  it('short id and standards', () => {
    expect(shortCheckId('k3f9a2c71d0e4b86a5c1')).toBe('k3f9a2c7');
    expect(standards('IS 456:2000 (plain and reinforced concrete); IS 13920:2016 (ductile detailing)')).toBe('IS 456:2000, IS 13920:2016');
    expect(standards('')).toBe('');
  });

  it('end of a sentence', () => {
    expect(endSentence('Column B3: Not built', 'en').endsWith('.')).toBe(true);
    expect(endSentence('कॉलम B3: नहीं बना', 'hi').endsWith('।')).toBe(true);
    expect(endSentence('Done.', 'en')).toBe('Done.');
    expect(endSentence('हो गया।', 'hi')).toBe('हो गया।');
    expect(endSentence('Is it done?', 'en')).toBe('Is it done?');
  });

  it('the finding line', () => {
    expect(findingTitle(missingB3, 'en')).toBe('Column B3, second floor: Not built');
    expect(findingTitle(missingB3, 'hi')).toBe('कॉलम B3, दूसरी मंज़िल: नहीं बना');
    const plinth = { kind: 'plinth_beam', label: 'Plinth beam C3-C4', status: 'shifted' } as const;
    expect(findingTitle(plinth, 'en')).toBe('Plinth beam C3-C4: Out of position');
    const confirmed = { ...missingB3, decision: { verdict: 'confirmed', at: '2026-12-08T10:00:00Z' } } as const;
    expect(findingLine(confirmed, 'en')).toBe('Column B3, second floor: Not built. Confirmed by a person.');
    expect(findingLine(confirmed, 'hi')).toBe('कॉलम B3, दूसरी मंज़िल: नहीं बना। इंसान ने पुष्टि की।');
    expect(findingLine(missingB3, 'en')).toBe('Column B3, second floor: Not built. Not yet confirmed by a person.');
    expect(findingLine(missingB3, 'hi')).toBe('कॉलम B3, दूसरी मंज़िल: नहीं बना। इंसान ने अभी पुष्टि नहीं की।');
    const dismissed = { ...missingB3, decision: { verdict: 'dismissed', at: '2026-12-08T10:00:00Z' } } as const;
    expect(findingLine(dismissed, 'en').endsWith('Not yet confirmed by a person.')).toBe(true);
    expect(findingLine(dismissed, 'hi').endsWith('इंसान ने अभी पुष्टि नहीं की।')).toBe(true);
    expect(confirmedState({ decision: undefined }, 'en')).toBe('Not yet confirmed by a person.');
  });

  it('the count line', () => {
    expect(countLine(75, 5, 'en')).toBe('75 elements checked. 5 of 75 need a person.');
    expect(countLine(75, 5, 'hi')).toBe('75 एलिमेंट जाँचे गए। 75 में से 5 को इंसान देखे।');
    expect(countLine(75, 1, 'en').endsWith('1 of 75 needs a person.')).toBe(true);
    expect(countLine(0, 0, 'en')).toBe('0 elements checked.');
    expect(countLine(0, 0, 'hi')).toBe('0 एलिमेंट जाँचे गए।');
  });

  it('the lines under the findings', () => {
    expect(unsureLine(0, 0, 'en')).toBeUndefined();
    expect(unsureLine(3, 39, 'en')).toBe('Cannot judge: 3. Not assessed: 39.');
    expect(unsureLine(3, 39, 'hi')).toBe('तय नहीं हो सका: 3। जाँचा नहीं गया: 39।');
    expect(passLine(70, 'en')).toBe('No difference seen: 70. That is not a sign‑off.');
    expect(passLine(70, 'hi')).toBe('कोई अंतर नहीं दिखा: 70। यह मंज़ूरी नहीं है।');
    expect(passLine(70, 'en', true)).toBe('Seen built: 70. Position and size not checked.');
    expect(passLine(70, 'hi', true)).toBe('बना हुआ दिखा: 70। जगह और साइज़ नहीं जाँचे गए।');
  });

  it('limits and the simulated site', () => {
    expect(limitsLine('en')).toBe('Visual check, not a survey. Confirm on site.');
    expect(limitsLine('hi')).toBe('यह देखकर की गई जाँच है, सर्वे नहीं। साइट पर पुष्टि करें।');
    expect(simulatedLine('en')).toBe('Simulated site, drawn by code, not a photo.');
    expect(simulatedLine('hi')).toBe('बनावटी साइट, कोड से बनी, फ़ोटो नहीं।');
  });

  it('Latin digits, no dots, no arrows, no old name', () => {
    const all: string[] = [];
    const walk = (v: unknown): void => {
      if (typeof v === 'string') all.push(v);
      else if (v && typeof v === 'object') Object.values(v).forEach(walk);
    };
    walk(MESSAGE_WORDS);
    expect(all.length).toBeGreaterThan(30);
    for (const s of all) {
      expect(s).not.toMatch(/[०-९]/);
      expect(s).not.toMatch(/[·•]/);
      expect(s).not.toMatch(/[←-⇿⟰-⟿⤀-⥿]/);
      expect(s).not.toContain('Pramaan');
      expect(s).not.toContain('प्रमाण');
    }
  });
});
