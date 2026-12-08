import { describe, expect, it } from 'vitest';
import { BRAND } from './brand.js';
import { STATUS_LABEL } from './findings.js';
import {
  MESSAGE_WORDS,
  PROPOSAL_ENGLISH_ONLY,
  UNIT_MESSAGE_WORDS,
  confirmedState,
  countLine,
  endSentence,
  findingLine,
  findingTitle,
  issueMessage,
  limitsLine,
  messageDate,
  proposalMessage,
  passLine,
  reportMessage,
  shortCheckId,
  simulatedLine,
  standards,
  unitCheckMessage,
  unsureLine,
} from './messages.js';
import type { Place } from './place/place.js';
import { SAMPLE_JOB } from './place/sample.js';
import { plannedAtPad } from './records.js';
import { decideUnit } from './unit/compare.js';
import { readPlate } from './unit/plate.js';
import { type PlateReply, REPLY_CH02, REPLY_DEVICE, REPLY_G01, REPLY_HIDDEN, REPLY_SIZE } from './unit/replies.js';
import type { PlatePart, Proposal, UnitCheck } from './unit/types.js';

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
        as_designed: 'Seen built',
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
        as_designed: 'बना दिखा',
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

const F19 = {
  severity: 'high',
  reference: 'IS 456:2000 (plain and reinforced concrete); IS 13920:2016 (ductile detailing)',
  decision: { verdict: 'confirmed', at: '2026-12-08T10:11:00.000Z' },
} as const;

const EN_ISSUE = {
  language: 'en',
  project: 'Shanti Residency · Block A',
  day: '2026-12-08',
  finding: F19,
  title: 'Column B3, second floor: Not built',
  seen: 'The drawing shows a column here. The picture shows none.',
  action: 'Inspect on site today and report to the structural engineer or safety officer before work continues here.',
  simulated: true,
  checkId: 'k3f9a2c71d0e4b86a5c1',
};

const HI_ISSUE = {
  ...EN_ISSUE,
  language: 'hi',
  title: 'कॉलम B3, दूसरी मंज़िल: नहीं बना',
  seen: 'ड्रॉइंग में यहाँ कॉलम है। तस्वीर में नहीं दिखा।',
  action: 'आज साइट पर देखें। यहाँ काम आगे बढ़ने से पहले स्ट्रक्चरल इंजीनियर या सेफ़्टी ऑफ़िसर को बताएँ।',
};

const EN_REPORT = {
  language: 'en',
  project: 'Shanti Residency · Block A',
  day: '2026-12-08',
  simulated: true,
  report: {
    headline: '75 elements checked. 5 of 75 need a person.',
    safety: ['Edge guardrail C1-C2, second floor slab: Not built. Confirmed by a person.'],
    deviations: ['Slab bay B2-C3, second floor: Not built. Confirmed by a person.', 'Column B3, second floor: Not built. Not yet confirmed by a person.'],
    progress: ['No difference seen: 70. That is not a sign‑off.'],
    actions: ['Send the structural deviations to the structural engineer and hold the next pour in those bays.'],
  },
};

describe('the issue as one text', () => {
  it('the issue in English, line for line', () => {
    expect(issueMessage(EN_ISSUE)).toBe(
      [
        'Setout site check. Shanti Residency Block A, 8 Dec 2026.',
        'Column B3, second floor: Not built.',
        'The drawing shows a column here. The picture shows none.',
        'High severity. Standard: IS 456:2000, IS 13920:2016.',
        'Confirmed by a person.',
        'To do: Inspect on site today and report to the structural engineer or safety officer before work continues here.',
        'Simulated site, drawn by code, not a photo.',
        'Visual check, not a survey. Confirm on site.',
        'Check k3f9a2c7',
      ].join('\n'),
    );
  });

  it('the issue in Hindi, line for line', () => {
    expect(issueMessage(HI_ISSUE)).toBe(
      [
        'Setout साइट जाँच। Shanti Residency Block A, 8 दिसंबर 2026।',
        'कॉलम B3, दूसरी मंज़िल: नहीं बना।',
        'ड्रॉइंग में यहाँ कॉलम है। तस्वीर में नहीं दिखा।',
        'गंभीर। स्टैंडर्ड: IS 456:2000, IS 13920:2016।',
        'इंसान ने पुष्टि की।',
        'करना है: आज साइट पर देखें। यहाँ काम आगे बढ़ने से पहले स्ट्रक्चरल इंजीनियर या सेफ़्टी ऑफ़िसर को बताएँ।',
        'बनावटी साइट, कोड से बनी, फ़ोटो नहीं।',
        'यह देखकर की गई जाँच है, सर्वे नहीं। साइट पर पुष्टि करें।',
        'जाँच k3f9a2c7',
      ].join('\n'),
    );
  });

  it('the name is the constant', () => {
    const issue = [issueMessage(EN_ISSUE), issueMessage(HI_ISSUE)];
    const day = [reportMessage(EN_REPORT), reportMessage({ ...EN_REPORT, language: 'hi' })];
    for (const m of [...issue, ...day]) {
      expect(m.split('\n')[0]?.startsWith(BRAND.name)).toBe(true);
      for (const line of m.split('\n')) expect(line).not.toContain('Pramaan');
    }
  });

  it('not confirmed, a real photograph, an assignee', () => {
    const en = issueMessage({ ...EN_ISSUE, finding: { ...F19, decision: undefined }, simulated: false, assignee: ' Site supervisor ' }).split('\n');
    expect(en[4]).toBe('Not yet confirmed by a person.');
    expect(en.some((l) => l.startsWith('Simulated site'))).toBe(false);
    expect(en[5]?.startsWith('To do: ')).toBe(true);
    expect(en[6]).toBe('Assign to: Site supervisor');
    const hi = issueMessage({ ...HI_ISSUE, simulated: false, assignee: ' Site supervisor ' }).split('\n');
    expect(hi[6]).toBe('किसे सौंपें: Site supervisor');
    expect(issueMessage({ ...EN_ISSUE, assignee: '   ' })).toBe(issueMessage(EN_ISSUE));
  });

  it('no severity, no standard', () => {
    const none = issueMessage({ ...EN_ISSUE, finding: { ...F19, severity: 'none', reference: '' } }).split('\n');
    expect(none).toHaveLength(8);
    expect(none.some((l) => l.startsWith('Standard') || l.endsWith('severity.'))).toBe(false);
    const medium = issueMessage({ ...EN_ISSUE, finding: { ...F19, severity: 'medium', reference: '' } }).split('\n');
    expect(medium[3]).toBe('Medium severity.');
  });

  it("a language with no wording gets the fixed lines in English and keeps the model's lines", () => {
    const lines = issueMessage({ ...EN_ISSUE, language: 'ta', title: 'தூண் B3: கட்டப்படவில்லை', seen: 'வரைபடத்தில் தூண் உள்ளது.', action: 'இன்று தளத்தில் பார்க்கவும்.' }).split('\n');
    expect(lines[0]).toBe('Setout site check. Shanti Residency Block A, 8 Dec 2026.');
    expect(lines[1]).toBe('தூண் B3: கட்டப்படவில்லை.');
    expect(lines[2]).toBe('வரைபடத்தில் தூண் உள்ளது.');
    expect(lines[3]).toBe('High severity. Standard: IS 456:2000, IS 13920:2016.');
    expect(lines[5]).toBe('To do: இன்று தளத்தில் பார்க்கவும்.');
  });

  it('a brace typed by a person stays', () => {
    expect(issueMessage({ ...EN_ISSUE, action: 'Fix {this}' }).split('\n')).toContain('To do: Fix {this}');
  });
});

describe('the day report as one text', () => {
  it('the day report in English', () => {
    expect(reportMessage(EN_REPORT)).toBe(
      [
        'Setout site check, day report. Shanti Residency Block A, 8 Dec 2026.',
        '75 elements checked. 5 of 75 need a person.',
        'Safety: 1',
        'Edge guardrail C1-C2, second floor slab: Not built. Confirmed by a person.',
        'Differences: 2',
        'Slab bay B2-C3, second floor: Not built. Confirmed by a person.',
        'Column B3, second floor: Not built. Not yet confirmed by a person.',
        'No difference seen: 70. That is not a sign‑off.',
        'To do: Send the structural deviations to the structural engineer and hold the next pour in those bays.',
        'Simulated site, drawn by code, not a photo.',
        'Visual check, not a survey. Confirm on site.',
      ].join('\n'),
    );
  });

  it('the day report in Hindi', () => {
    const line = 'स्लैब बे B2-C3, दूसरी मंज़िल: नहीं बना। इंसान ने पुष्टि की।';
    const lines = reportMessage({
      language: 'hi',
      project: 'Shanti Residency · Block A',
      day: '2026-12-08',
      simulated: false,
      report: { headline: '75 एलिमेंट जाँचे गए। 75 में से 5 को इंसान देखे।', safety: [], deviations: [line], progress: ['कोई अंतर नहीं दिखा: 70। यह मंज़ूरी नहीं है।'], actions: ['आज साइट पर देखें।'] },
    }).split('\n');
    expect(lines).toEqual([
      'Setout साइट जाँच, दिन की रिपोर्ट। Shanti Residency Block A, 8 दिसंबर 2026।',
      '75 एलिमेंट जाँचे गए। 75 में से 5 को इंसान देखे।',
      'सेफ़्टी: 0',
      'अंतर: 1',
      line,
      'कोई अंतर नहीं दिखा: 70। यह मंज़ूरी नहीं है।',
      'करना है: आज साइट पर देखें।',
      'यह देखकर की गई जाँच है, सर्वे नहीं। साइट पर पुष्टि करें।',
    ]);
  });

  it('a day with no check', () => {
    const lines = reportMessage({ language: 'en', project: 'Shanti Residency · Block A', day: '2026-12-08', simulated: false, report: { headline: '0 elements checked.', safety: [], deviations: [], progress: [], actions: [] } }).split('\n');
    expect(lines).toEqual(['Setout site check, day report. Shanti Residency Block A, 8 Dec 2026.', '0 elements checked.', 'Visual check, not a survey. Confirm on site.']);
  });

  it('no check id in a day report', () => {
    for (const lang of ['en', 'hi']) {
      for (const line of reportMessage({ ...EN_REPORT, language: lang }).split('\n')) {
        expect(line.startsWith('Check ')).toBe(false);
        expect(line.startsWith('जाँच ')).toBe(false);
      }
    }
  });
});

// The unit check and the proposal (messages.md sections 3 and 4).

const { records, equipment, spec } = SAMPLE_JOB;
const placedAt = (padId: string, level: number): Place => ({ status: 'placed', basis: 'placed_by_geometry', sheet: 'floor-3', level, aimAt: 'unit', pad: { id: padId, level } });
const noSheet: Place = { status: 'cannot_place', reason: 'no_sheet_in_view' };
const CHECK_ID = 'k3f9a2c71d0e4b86a5c1';

/** A stored check made the way the server makes it: the plate read, the one answer decided, the rest as the record holds it. */
function checkOf(reply: PlateReply | PlatePart, place: Place, padId?: string, over: Partial<UnitCheck> = {}): UnitCheck {
  const plate = 'plate_found' in reply ? readPlate(reply, REPLY_SIZE) : reply;
  const planned = padId !== undefined ? plannedAtPad(equipment, records, padId) : undefined;
  const d = decideUnit({ place, plate, planned, records, equipment, spec });
  if (d.outcome !== null && d.compared.some((c) => c.match)) plate.basis = 'text_matched_exactly';
  return {
    id: CHECK_ID,
    createdAt: '2026-12-09T09:00:00.000Z',
    projectId: 'plant-sample',
    projectName: 'Plant building',
    sample: true,
    aim: [0.5, 0.5],
    aimAt: 'unit',
    outcome: d.outcome,
    place,
    plate,
    candidates: d.candidates,
    compared: d.compared,
    nearest: d.nearest,
    proposals: [],
    withdrew: [],
    recordsFrom: 'sample_job',
    mode: 'live',
    model: 'model-x',
    usage: { calls: 1, inputTokens: 0, outputTokens: 0, cachedTokens: 0 } as UnitCheck['usage'],
    durationMs: 100,
    appVersion: 'test',
    width: 2000,
    height: 1500,
    hashes: { photo: 'h' },
    images: { photo: 'p' },
    ...(planned ? { planned } : {}),
    ...(d.why ? { why: d.why } : {}),
    ...(d.unit ? { unit: d.unit } : {}),
    ...(d.unitRecords ? { unitRecords: d.unitRecords } : {}),
    ...(d.submittalApproved !== undefined ? { submittalApproved: d.submittalApproved } : {}),
    ...over,
  };
}

const DEVANAGARI_DIGIT = /[०-९]/;
const headline = checkOf(REPLY_CH02, placedAt('P-1', 3), 'P-1', { proposals: [{ kind: 'delivery_issue', delivery: 'D-014', issue: 'wrong_location' }] });
const notFree: Proposal = { kind: 'drop_off_not_free', delivery: 'D-013', pad: 'P-1', standingUnit: 'G-01', bookedUnit: 'CH-01', bookedDate: '2026-12-12' };
const g01 = checkOf(REPLY_G01, placedAt('P-1', 3), 'P-1', { proposals: [notFree] });

describe('the message of a unit check', () => {
  it('the headline check in English, line for line as messages.md section 3, with the name from BRAND', () => {
    expect(unitCheckMessage(headline, 'en').split('\n')).toEqual([
      `${BRAND.name} unit check k3f9a2c7.`,
      'Right model, planned elsewhere.',
      'You are at pad P-1, Level 3. CH-02 is planned for pad P-2, Level 4.',
      'Needed by: Set chillers, Level 4, 14 Dec.',
      'Placed by geometry. PO 1045 line 3: text matched exactly.',
      'Waiting for a person.',
    ]);
  });

  it('the headline check in Hindi, line for line as messages.md section 3', () => {
    expect(unitCheckMessage(headline, 'hi').split('\n')).toEqual([
      `${BRAND.name} यूनिट जाँच k3f9a2c7।`,
      'सही मॉडल, प्लान में दूसरी जगह।',
      'आप पैड P-1, लेवल 3 पर हैं। CH-02 का प्लान पैड P-2, लेवल 4 पर है।',
      'इस काम के लिए चाहिए: Set chillers, Level 4, 14 दिसंबर।',
      'ज्यामिति से जगह तय हुई। प्लेट PO 1045 लाइन 3 से अक्षर-अक्षर मिली।',
      'इंसान के फ़ैसले का इंतज़ार।',
    ]);
  });

  it('a person confirmed the proposal: the waiting line gives way to the confirmed line', () => {
    const decided = { ...headline, proposals: [{ ...headline.proposals[0]!, decision: { verdict: 'confirmed', at: '2026-12-09T10:00:00.000Z' } } as Proposal] };
    const lines = unitCheckMessage(decided, 'en').split('\n');
    expect(lines.at(-1)).toBe('Confirmed by a person.');
    expect(lines).not.toContain('Waiting for a person.');
  });

  it('On no order carries the two nearest lines', () => {
    const check = checkOf(REPLY_DEVICE, placedAt('P-1', 3), 'P-1');
    const lines = unitCheckMessage(check, 'en').split('\n');
    expect(lines.slice(0, 3)).toEqual([`${BRAND.name} unit check k3f9a2c7.`, 'On no order.', 'No order line has this model or serial.']);
    const at = lines.indexOf('Nearest order lines:');
    expect(at).toBe(3);
    expect(lines[at + 1]).toMatch(/^- PO 1045 line \d: model differs at the 8th character$/);
    expect(lines[at + 2]).toMatch(/^- PO 1045 line \d: model differs at the 8th character$/);
    expect(lines[at + 3]).toBe('Place: pad P-1, Level 3');
    expect(lines).not.toContain('Waiting for a person.');
    expect(unitCheckMessage(check, 'hi')).toContain('सबसे पास की ऑर्डर लाइनें:\n- PO 1045 लाइन ');
  });

  it('Cannot read the plate carries the reason and the next step, and still states the place', () => {
    const check = checkOf(REPLY_HIDDEN, placedAt('P-1', 3), 'P-1');
    expect(unitCheckMessage(check, 'en').split('\n')).toEqual([
      `${BRAND.name} unit check k3f9a2c7.`,
      'Cannot read the plate.',
      'Last characters hidden. Nothing was matched.',
      'Move what covers the plate. Take the photo again.',
      'Place: pad P-1, Level 3',
      'Placed by geometry.',
    ]);
    expect(unitCheckMessage(check, 'hi')).toContain('प्लेट पढ़ी नहीं जा सकी।\nआख़िरी अक्षर ढके हैं। कुछ भी मिलाया नहीं गया।\nप्लेट के ऊपर जो भी है, उसे हटाएँ। फ़ोटो फिर से लें।\nजगह: पैड P-1, लेवल 3');
  });

  it('Cannot place says its reason once, then the next step and the plate half', () => {
    const lines = unitCheckMessage(checkOf(REPLY_CH02, noSheet), 'en').split('\n');
    expect(lines).toEqual([
      `${BRAND.name} unit check k3f9a2c7.`,
      'Cannot place.',
      'No floor sheet is in this photo.',
      'Bring the printed floor sheet into the photo. Take the photo again.',
      'Plate: CH-02, matches PO 1045 line 3. CH-02 is planned for pad P-2, Level 4.',
      'Needed by: Set chillers, Level 4, 14 Dec.',
      'No model call. Place from the sheet’s code. PO 1045 line 3: text matched exactly.',
    ]);
  });

  it('a margin is a line of its own after the place', () => {
    const place = { ...placedAt('P-1', 3), margin: { m: 0.43 } } as unknown as Place;
    const lines = unitCheckMessage(checkOf(REPLY_DEVICE, place, 'P-1'), 'en').split('\n');
    expect(lines).toContain('Margin from this photo: 0.4 m');
  });

  it('no model: Not assessed with its reason', () => {
    const lines = unitCheckMessage(checkOf({ status: 'not_assessed', reason: 'no_model' }, placedAt('P-1', 3), 'P-1'), 'en').split('\n');
    expect(lines.slice(0, 3)).toEqual([`${BRAND.name} unit check k3f9a2c7.`, 'Not assessed.', 'No AI model is connected.']);
  });

  it('a side answer stays in English, in both languages', () => {
    const base = checkOf({ status: 'read', model: { text: 'WC-350-A' }, serial: { text: 'K24-07731' } }, placedAt('P-1', 3), 'P-1');
    const check: UnitCheck = { ...base, outcome: 'model_only', why: 'no_serial_on_plate', candidates: [{ tag: 'CH-01' }] };
    const en = unitCheckMessage(check, 'en').split('\n');
    expect(en[1]).toBe('This model is on an order line. The plate shows no serial to tell units apart.');
    expect(unitCheckMessage(check, 'hi').split('\n')[1]).toBe(en[1]);
  });

  it('a check with no answer has no message', () => {
    expect(() => unitCheckMessage(checkOf({ status: 'reading' }, placedAt('P-1', 3)), 'en')).toThrow(/no answer/);
  });
});

describe('the message of a proposal', () => {
  it('drop-off not free names delivery D-013, pad P-1 and the standing unit, line for line as messages.md section 4', () => {
    expect(proposalMessage(g01, notFree).split('\n')).toEqual([
      'Drop-off not free.',
      'G-01 stands on pad P-1. Pad P-1 is booked for delivery D-013 (CH-01) on 12 Dec.',
      '',
      'Proposed for Amber: move delivery D-013 or clear pad P-1.',
      'Waiting for a person. No record has been changed.',
      '',
      'Records cited',
      '- Delivery D-013: CH-01, PO 1045 line 2, booked 12 Dec, drop-off location pad P-1, Level 3',
      '- Schedule activity: Set chillers, Level 3, 12 Dec',
      '- G-01: PO 1052 line 1, planned for pad P-3, Level 3',
      `- ${BRAND.name} unit check k3f9a2c7`,
      '',
      'Basis: pad placed by geometry. Plate text matched exactly.',
      'Sample data. Photo check on a 1:50 table model. Visual check, not a survey.',
    ]);
  });

  it('holds no "sent" and no "approved" until the proposal carries a confirmed decision', () => {
    for (const lang of ['en', 'hi'] as const) {
      const text = proposalMessage(g01, notFree, lang);
      expect(text).not.toMatch(/\bsent\b/i);
      expect(text).not.toMatch(/approved/i);
    }
    const decided: Proposal = { ...notFree, decision: { verdict: 'confirmed', at: new Date(2026, 11, 12, 15, 52).toISOString() } };
    const lines = proposalMessage({ ...g01, proposals: [decided] }, decided).split('\n');
    expect(lines).toContain('Approved by a person, 3:52 pm. No record has been changed.');
    expect(lines).not.toContain('Waiting for a person. No record has been changed.');
    expect(lines.join('\n')).not.toMatch(/\bsent\b/i);
  });

  it('in Hindi the lines that have Hindi are Hindi, and the lines of PROPOSAL_ENGLISH_ONLY stay English', () => {
    const lines = proposalMessage(g01, notFree, 'hi').split('\n');
    expect(lines.slice(0, 5)).toEqual([
      'ड्रॉप-ऑफ़ खाली नहीं।',
      'G-01 पैड P-1 पर रखा है। पैड P-1 12 दिसंबर को डिलीवरी D-013 (CH-01) के लिए बुक है।',
      '',
      'Amber के लिए प्रस्ताव: डिलीवरी D-013 की तारीख़ बदलें या पैड P-1 खाली करें।',
      'इंसान के फ़ैसले का इंतज़ार। ' + PROPOSAL_ENGLISH_ONLY.noRecordChanged,
    ]);
    expect(lines).toContain(PROPOSAL_ENGLISH_ONLY.recordsCited);
    expect(lines).toContain(PROPOSAL_ENGLISH_ONLY.sample);
  });

  it('a delivery issue and a confirmed drop-off give their own lines and cite the unit’s records', () => {
    const issue = headline.proposals[0]!;
    expect(proposalMessage(headline, issue).split('\n')).toEqual([
      'Proposed for Amber: delivery issue on D-014, wrong location.',
      'Waiting for a person. No record has been changed.',
      '',
      'Records cited',
      '- Delivery D-014: CH-02, PO 1045 line 3, booked 14 Dec, drop-off location pad P-2, Level 4',
      '- Schedule activity: Set chillers, Level 4, 14 Dec',
      `- ${BRAND.name} unit check k3f9a2c7`,
      '',
      'Basis: pad placed by geometry. Plate text matched exactly.',
      'Sample data. Photo check on a 1:50 table model. Visual check, not a survey.',
    ]);
    const ok: Proposal = { kind: 'drop_off_confirmed', delivery: 'D-013' };
    const ch01 = checkOf({ status: 'read', model: { text: 'WC-350-A' }, serial: { text: 'K24-07729' } }, placedAt('P-1', 3), 'P-1', { proposals: [ok] });
    const lines = proposalMessage(ch01, ok).split('\n');
    expect(lines[0]).toBe('Delivery D-013: drop-off location confirmed.');
    expect(lines).toContain('Waiting for a person. No record has been changed.');
  });

  it('a withdrawn or a dismissed proposal has no message', () => {
    const withdrawn: Proposal = { ...notFree, withdrawn: { at: '2026-12-12T10:22:00.000Z', by: 'u2' } };
    expect(() => proposalMessage({ ...g01, proposals: [withdrawn] }, withdrawn)).toThrow(/withdrawn/);
    const dismissed: Proposal = { ...notFree, decision: { verdict: 'dismissed', at: '2026-12-12T10:22:00.000Z' } };
    expect(() => proposalMessage({ ...g01, proposals: [dismissed] }, dismissed)).toThrow(/dismissed/);
  });

  it('a proposal the check does not hold has no message', () => {
    expect(() => proposalMessage(headline, notFree)).toThrow(/holds no proposal/);
  });
});

describe('every unit message', () => {
  const sample = [
    ...(['en', 'hi'] as const).flatMap((lang) => [
      unitCheckMessage(headline, lang),
      unitCheckMessage(checkOf(REPLY_DEVICE, placedAt('P-1', 3), 'P-1'), lang),
      unitCheckMessage(checkOf(REPLY_HIDDEN, placedAt('P-1', 3), 'P-1'), lang),
      proposalMessage(g01, notFree, lang),
    ]),
    ...Object.values(UNIT_MESSAGE_WORDS).flatMap((p) => [p.en, p.hi]),
  ];

  it('holds no old name, no middle dot and no Devanagari digit', () => {
    for (const text of sample) {
      expect(text).not.toContain('Pramaan');
      expect(text).not.toContain('प्रमाण');
      expect(text).not.toMatch(/[·•]/);
      expect(text).not.toMatch(DEVANAGARI_DIGIT);
    }
  });
});
