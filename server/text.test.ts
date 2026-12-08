import { describe, expect, it } from 'vitest';
import type { CheckRun } from '../shared/api.js';
import type { Finding } from '../shared/findings.js';
import { findingLine } from '../shared/messages.js';
import { dayFacts, issueTemplate, reportTemplate, seenSentence } from './text.js';

let counter = 0;

function finding(over: Partial<Finding> = {}): Finding {
  return {
    n: 1,
    elementId: 'COL-S2-B3',
    kind: 'column',
    label: 'Column B3 · second floor',
    status: 'missing',
    confidence: 0.96,
    note: '',
    severity: 'high',
    why: '',
    reference: 'IS 456:2000 (plain and reinforced concrete)',
    secondLook: 'agreed',
    ...over,
  };
}

/** A finding on its own element id. */
function own(over: Partial<Finding>): Finding {
  counter += 1;
  return finding({ n: counter, elementId: `EL-${counter}`, label: `Column B${counter} · second floor`, ...over });
}

function run(findings: Finding[], over: Partial<CheckRun> = {}): CheckRun {
  counter += 1;
  return {
    id: `run${counter}`,
    createdAt: `2026-12-08T10:${String(counter % 60).padStart(2, '0')}:00.000Z`,
    projectId: 'p',
    projectName: 'P',
    anchorId: 'P1',
    source: 'upload',
    mode: 'live',
    model: 'm',
    appVersion: 'x',
    durationMs: 1,
    usage: { calls: 1, inputTokens: 1, outputTokens: 1 },
    costUsd: 0,
    costInr: 0,
    width: 1,
    height: 1,
    marks: [],
    findings,
    warnings: [],
    hashes: { photo: 'a', design: 'b' },
    images: { photo: 'a', design: 'b' },
    ...over,
  } as CheckRun;
}

function hardCase(): Finding[] {
  return [
    ...Array.from({ length: 5 }, () => own({ status: 'missing' })),
    own({ status: 'shifted', offsetCm: 40, direction: 'right' }),
    own({ status: 'different' }),
    ...Array.from({ length: 3 }, () => own({ status: 'cannot_judge', confidence: 0.4 })),
    own({ status: 'as_designed', confidence: 0.55 }),
    ...Array.from({ length: 39 }, () => own({ status: 'not_assessed', confidence: 0 })),
    ...Array.from({ length: 26 }, () => own({ status: 'as_designed', confidence: 0.95 })),
  ];
}

function fiveMissing() {
  const guardrail = own({ kind: 'guardrail', label: 'Edge guardrail C1-C2 · second floor slab', status: 'missing' });
  const confirmed = own({ status: 'missing', decision: { verdict: 'confirmed', at: '2026-12-08T11:00:00.000Z' } as Finding['decision'] });
  const rest = Array.from({ length: 3 }, () => own({ status: 'missing' }));
  const passes = Array.from({ length: 70 }, () => own({ status: 'as_designed', confidence: 0.95 }));
  return { guardrail, confirmed, facts: dayFacts([run([guardrail, confirmed, ...rest, ...passes])]) };
}

describe('seenSentence', () => {
  it('an issue says flagged, never found', () => {
    expect(seenSentence(finding({ status: 'missing' }))).toBe('A photo check flagged this element as not built.');
    expect(seenSentence(finding({ status: 'shifted', offsetCm: 40, direction: 'right' }))).toBe(
      'A photo check flagged this element as out of position, about 40 cm right of its design position, as seen in the photo.',
    );
    expect(seenSentence(finding({ status: 'different' }))).toBe('A photo check flagged this element as different from the drawing.');
    for (const status of ['missing', 'shifted', 'different', 'cannot_judge', 'not_assessed', 'as_designed'] as const) {
      const f = finding({ status });
      expect(seenSentence(f)).not.toContain('found this element');
      expect(issueTemplate(f).description).not.toContain('found this element');
    }
  });
});

describe('the issue template', () => {
  it('is worded in English and Hindi, and in English for any other language', () => {
    const en = issueTemplate(finding({}));
    expect(en).toEqual({
      title: 'Column B3, second floor: Not built',
      location: 'Column B3 · second floor',
      description: 'A photo check flagged this element as not built.',
      action: 'Inspect on site today and report to the structural engineer or safety officer before work continues here.',
    });
    const hi = issueTemplate(finding({}), 'hi');
    expect(hi.title).toBe('कॉलम B3, दूसरी मंज़िल: नहीं बना');
    expect(hi.action).toBe('आज साइट पर देखें। यहाँ काम आगे बढ़ने से पहले स्ट्रक्चरल इंजीनियर या सेफ़्टी ऑफ़िसर को बताएँ।');
    expect(hi.description).toBe(en.description);
    expect(issueTemplate(finding({}), 'ta')).toEqual(en);
  });

  it('asks for a look when nobody could judge, and for a correction at medium severity', () => {
    const look = 'Look at this element on site and record whether it matches the drawing, or photograph it from closer and check again.';
    for (const language of ['en', 'hi', 'ta']) expect(issueTemplate(finding({ status: 'cannot_judge' }), language).action).toBe(look);
    expect(issueTemplate(finding({ severity: 'medium' })).action).toBe('Inspect on site and correct before the following trade starts.');
  });
});

describe('the counts of a day', () => {
  it('add up', () => {
    const facts = dayFacts([run(hardCase())]);
    expect(facts).toMatchObject({ elements: 76, needPerson: 11, cannotJudge: 3, notAssessed: 39, noDifference: 26, matched: 27, unsure: 42, virtualChecks: 0 });
    expect(facts.needPerson + facts.notAssessed + facts.noDifference).toBe(facts.elements);
    expect(facts.unsure).toBe(facts.cannotJudge + facts.notAssessed);
  });

  it('leave a false alarm out of the day report', () => {
    const all = hardCase();
    const dismissed = all[0] as Finding;
    dismissed.decision = { verdict: 'dismissed', at: '2026-12-08T11:00:00.000Z' } as Finding['decision'];
    const facts = dayFacts([run(all)]);
    expect(facts).toMatchObject({ elements: 75, needPerson: 10 });
    expect([...facts.safety, ...facts.deviations].some((f) => f.elementId === dismissed.elementId)).toBe(false);
  });

  it('take the latest answer for an element, and count a virtual check as one', () => {
    const first = run([finding({ status: 'missing' })], { createdAt: '2026-12-08T09:00:00.000Z' });
    const second = run([finding({ status: 'as_designed', confidence: 0.95 })], { createdAt: '2026-12-08T10:00:00.000Z' });
    const facts = dayFacts([first, second]);
    expect(facts.elements).toBe(1);
    expect(facts.deviations).toEqual([]);
    expect(dayFacts([run([finding({})], { source: 'virtual' })]).virtualChecks).toBe(1);
  });

  it('list the worst first', () => {
    const chajja = own({ kind: 'chajja', label: 'Chajja C2-C3 · ground floor', status: 'missing', severity: 'medium' });
    const column = own({ status: 'missing', severity: 'high' });
    const facts = dayFacts([run([chajja, column])]);
    expect(facts.deviations.map((f) => f.elementId)).toEqual([column.elementId, chajja.elementId]);
  });
});

describe('the report template', () => {
  it('in English counts by the one rule and lists each finding with its confirmed state', () => {
    const { guardrail, confirmed, facts } = fiveMissing();
    const report = reportTemplate(facts);
    expect(report.headline).toBe('75 elements checked. 5 of 75 need a person.');
    expect(report.safety).toHaveLength(1);
    expect(report.safety[0]).toMatch(/Not built\. Not yet confirmed by a person\.$/);
    expect(report.safety[0]).toContain('Edge guardrail');
    expect(guardrail.kind).toBe('guardrail');
    const line = report.deviations.find((l) => l.endsWith('Confirmed by a person.'));
    expect(line).toMatch(/Not built\. Confirmed by a person\.$/);
    expect(confirmed.decision?.verdict).toBe('confirmed');
    expect(report.progress).toEqual(['No difference seen: 70. That is not a sign‑off.']);
    for (const l of [report.headline, ...report.safety, ...report.deviations, ...report.progress, ...report.actions]) {
      expect(l).not.toMatch(/match|\(|as-built/);
    }
  });

  it('in Hindi uses the worded sentences, and English where none exists', () => {
    const { facts } = fiveMissing();
    const report = reportTemplate(facts, 'hi');
    expect(report.headline).toBe('75 एलिमेंट जाँचे गए। 75 में से 5 को इंसान देखे।');
    expect(report.deviations.some((l) => /^कॉलम B\d+, दूसरी मंज़िल: नहीं बना। इंसान ने अभी पुष्टि नहीं की।$/.test(l))).toBe(true);
    expect(findingLine(finding({}), 'hi')).toBe('कॉलम B3, दूसरी मंज़िल: नहीं बना। इंसान ने अभी पुष्टि नहीं की।');
    expect(report.progress).toEqual(['कोई अंतर नहीं दिखा: 70। यह मंज़ूरी नहीं है।']);
    expect(report.actions).toContain('स्ट्रक्चर के अंतर स्ट्रक्चरल इंजीनियर को भेजें और उन बे में अगली ढलाई रोकें।');
    expect(report.actions).toContain('Barricade and make safe every fall hazard listed under Safety before work resumes near it.');
  });

  it('gives cannot judge and not assessed their own line', () => {
    const facts = dayFacts([run(hardCase())]);
    expect(reportTemplate(facts).progress[0]).toBe('Cannot judge: 3. Not assessed: 39.');
    const clean = dayFacts([run([own({ status: 'as_designed', confidence: 0.95 })])]);
    expect(reportTemplate(clean).progress).toEqual(['No difference seen: 1. That is not a sign‑off.']);
  });

  it('for a day with no check is the count line alone', () => {
    expect(reportTemplate(dayFacts([]))).toEqual({ headline: '0 elements checked.', safety: [], deviations: [], progress: [], actions: [] });
  });

  it('for a language with no wording is the English template', () => {
    const { facts } = fiveMissing();
    expect(reportTemplate(facts, 'ta')).toEqual(reportTemplate(facts, 'en'));
  });
});
