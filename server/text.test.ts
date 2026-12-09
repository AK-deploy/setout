import { describe, expect, it } from 'vitest';
import type { CheckRun } from '../shared/api.js';
import type { Finding } from '../shared/findings.js';
import { demoProject } from '../shared/demo.js';
import { findingLine } from '../shared/messages.js';
import { ModelCallError, type Provider, type TextTask } from './ai/provider.js';
import { TEXT_SCHEMAS } from './ai/schemas.js';
import { ask, dayFacts, draftIssue, draftReport, issueTemplate, reportTemplate, seenSentence } from './text.js';
import { readFileSync } from 'node:fs';

let counter = 0;
const ACT_BARRICADE_TEXT = 'Barricade and make safe every fall hazard listed under Safety before work resumes near it.';
const ACT_STRUCTURAL_TEXT = 'Send the structural deviations to the structural engineer and hold the next pour in those bays.';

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
    expect(seenSentence(finding({ status: 'different' }))).toBe('A photo check flagged this element as different from the drawing.');
    for (const status of ['missing', 'shifted', 'different', 'cannot_judge', 'not_assessed', 'as_designed'] as const) {
      const f = finding({ status });
      expect(seenSentence(f)).not.toContain('found this element');
      expect(issueTemplate(f).description).not.toContain('found this element');
    }
  });
});

describe('no position verdict in an issue', () => {
  it('gives a stored shifted finding the general sentence, with no offset', () => {
    const shifted = finding({ status: 'shifted', offsetCm: 40, direction: 'right' });
    expect(seenSentence(shifted)).toBe('A photo check flagged this element.');
    for (const language of ['en', 'hi', 'ta']) {
      const template = issueTemplate(shifted, language);
      for (const sentence of Object.values(template)) expect(sentence).not.toMatch(/out of position| cm/);
    }
  });

  it('passes no offset to the model', async () => {
    const { provider, tasks } = model(() => issueAnswer);
    await draftIssue(provider, finding({ status: 'shifted', offsetCm: 40, direction: 'right' }), 'en', signal);
    await draftReport(provider, [run([own({ status: 'shifted', offsetCm: 40, direction: 'right' })])], options, signal);
    expect(tasks).toHaveLength(2);
    for (const task of tasks) expect(task.user).not.toMatch(/offset|40 cm|design position/);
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

describe('a missing slab', () => {
  const slab = () => own({ kind: 'slab', label: 'Slab bay B2 · first floor', status: 'missing', severity: 'high' });

  it('stands under safety only, with the guardrail; the column alone is a deviation', () => {
    const bay = slab();
    const guardrail = own({ kind: 'guardrail', label: 'Edge guardrail C1-C2 · second floor slab', status: 'missing', severity: 'high' });
    const column = own({ status: 'missing' });
    const facts = dayFacts([run([bay, guardrail, column])]);
    expect(facts.safety.map((f) => f.elementId).sort()).toEqual([bay.elementId, guardrail.elementId].sort());
    expect(facts.deviations.map((f) => f.elementId)).toEqual([column.elementId]);
    expect(facts.safety.some((f) => facts.deviations.includes(f))).toBe(false);
    const report = reportTemplate(facts);
    expect(report.safety.filter((l) => l.includes('Slab bay B2'))).toHaveLength(1);
    expect(report.deviations.some((l) => l.includes('Slab bay B2'))).toBe(false);
  });

  it('as the only flag leaves no deviation line, and the barricade then the structural engineer action are due', () => {
    const facts = dayFacts([run([slab()])]);
    expect(facts.deviations).toEqual([]);
    expect(facts.safety).toHaveLength(1);
    expect(reportTemplate(facts).actions).toEqual([ACT_BARRICADE_TEXT, ACT_STRUCTURAL_TEXT]);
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
    expect(report.progress).toEqual(['Seen built: 70. Position and size not checked.']);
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
    expect(report.progress).toEqual(['बना हुआ दिखा: 70। जगह और साइज़ नहीं जाँचे गए।']);
    expect(report.actions).toContain('स्ट्रक्चर के अंतर स्ट्रक्चरल इंजीनियर को भेजें और उन बे में अगली ढलाई रोकें।');
    expect(report.actions).toContain('Barricade and make safe every fall hazard listed under Safety before work resumes near it.');
  });

  it('says "Seen built" of every pass, never "No difference seen", in both languages', () => {
    const { facts } = fiveMissing();
    for (const language of ['en', 'hi', 'ta']) {
      const progress = reportTemplate(facts, language).progress;
      expect(progress).toHaveLength(1);
      expect(progress[0]).toBe(language === 'hi' ? 'बना हुआ दिखा: 70। जगह और साइज़ नहीं जाँचे गए।' : 'Seen built: 70. Position and size not checked.');
      expect(progress.join(' ')).not.toMatch(/No difference seen|कोई अंतर नहीं दिखा/);
    }
    expect(facts.needPerson + facts.notAssessed + facts.noDifference).toBe(facts.elements);
  });

  it('gives cannot judge and not assessed their own line', () => {
    const facts = dayFacts([run(hardCase())]);
    expect(reportTemplate(facts).progress[0]).toBe('Cannot judge: 3. Not assessed: 39.');
    const clean = dayFacts([run([own({ status: 'as_designed', confidence: 0.95 })])]);
    expect(reportTemplate(clean).progress).toEqual(['Seen built: 1. Position and size not checked.']);
  });

  it('for a day with no check is the count line alone', () => {
    expect(reportTemplate(dayFacts([]))).toEqual({ headline: '0 elements checked.', safety: [], deviations: [], progress: [], actions: [] });
  });

  it('for a language with no wording is the English template', () => {
    const { facts } = fiveMissing();
    expect(reportTemplate(facts, 'ta')).toEqual(reportTemplate(facts, 'en'));
  });
});

const signal = new AbortController().signal;

const noModel: Provider = {
  mode: 'standin',
  model: 'none',
  look: () => {
    throw new Error('called with no model');
  },
  text: () => {
    throw new Error('called with no model');
  },
  read: () => {
    throw new Error('called with no model');
  },
};

function model(answer: (task: TextTask) => unknown) {
  const tasks: TextTask[] = [];
  const provider: Provider = {
    mode: 'live',
    model: 'test-model',
    look: async () => {
      throw new Error('not used');
    },
    read: async () => {
      throw new Error('not used');
    },
    text: async (task) => {
      tasks.push(task);
      const raw = answer(task);
      if (raw instanceof Error) throw raw;
      return { raw, usage: { calls: 1, inputTokens: 400, outputTokens: 120 }, model: 'test-model' };
    },
  };
  return { provider, tasks };
}

const UNUSABLE = { outcome: 'invalid', message: 'The model’s answer could not be used.' };
const issueAnswer = { title: 'A column is missing', location: 'x', description: 'The drawing shows a column here. The picture shows none.', action: 'Tell the engineer.' };
const options = { language: 'en', project: 'P', day: '2026-12-08' };

describe('no model, no call', () => {
  it('drafts the template without asking anything', async () => {
    const f = finding({});
    const issue = await draftIssue(noModel, f, 'hi', signal);
    expect(issue).toEqual({ value: issueTemplate(f, 'hi'), by: 'template', usage: { calls: 0, inputTokens: 0, outputTokens: 0 }, model: 'none' });
    expect(issue.failure).toBeUndefined();
    const report = await draftReport(noModel, [run([finding({})])], options, signal);
    expect(report.by).toBe('template');
    expect(report.value).toEqual(reportTemplate(report.facts, 'en'));
    expect(report.failure).toBeUndefined();
  });

  it('asks no model for a day with no check', async () => {
    const { provider, tasks } = model(() => ({}));
    const report = await draftReport(provider, [], options, signal);
    expect(report.by).toBe('template');
    expect(report.value).toEqual(reportTemplate(dayFacts([]), 'en'));
    expect(tasks).toEqual([]);
  });
});

describe('the issue draft', () => {
  it('keeps the fixed title and location in English and Hindi', async () => {
    const { provider } = model(() => issueAnswer);
    const en = await draftIssue(provider, finding({}), 'en', signal);
    expect(en.by).toBe('model');
    expect(en.value).toEqual({ ...issueAnswer, title: 'Column B3, second floor: Not built', location: 'Column B3 · second floor' });
    const hi = await draftIssue(provider, finding({}), 'hi', signal);
    expect(hi.value.title).toBe('कॉलम B3, दूसरी मंज़िल: नहीं बना');
    expect(hi.value.description).toBe(issueAnswer.description);
    expect(hi.value.action).toBe(issueAnswer.action);
  });

  it('keeps the model’s four fields in another language', async () => {
    const { provider } = model(() => issueAnswer);
    const ta = await draftIssue(provider, finding({}), 'ta', signal);
    expect(ta.by).toBe('model');
    expect(ta.value).toEqual(issueAnswer);
  });

  it('says what the model is asked', async () => {
    const { provider, tasks } = model((task) => (task.purpose === 'issue_draft' ? issueAnswer : task.purpose === 'day_report' ? { headline: 'h', safety: [], deviations: [], progress: [], actions: [] } : { answer: 'M25.', cited: ['Concrete'], unknown: false }));
    await draftIssue(provider, finding({}), 'ta', signal);
    expect(tasks[0]?.purpose).toBe('issue_draft');
    expect(tasks[0]?.schema).toBe(TEXT_SCHEMAS.issue);
    expect(tasks[0]?.user).toContain('"language": "Tamil"');
    await draftReport(provider, [run([finding({})])], options, signal);
    expect(tasks[1]?.purpose).toBe('day_report');
    const el = demoProject().elements.find((e) => e.id === 'COL-S0-C2');
    if (!el) throw new Error('demo element missing');
    await ask(provider, el, 'What concrete grade?', 'en', signal);
    expect(tasks[2]?.purpose).toBe('question');
  });

  it('no stand-in answer is handed over', async () => {
    const { provider, tasks } = model((task) => (task.purpose === 'issue_draft' ? issueAnswer : task.purpose === 'day_report' ? { headline: 'h', safety: [], deviations: [], progress: [], actions: [] } : { answer: 'M25.', cited: ['Concrete'], unknown: false }));
    await draftIssue(provider, finding({}), 'en', signal);
    await draftReport(provider, [run([finding({})])], options, signal);
    const el = demoProject().elements.find((e) => e.id === 'COL-S0-C2');
    if (!el) throw new Error('demo element missing');
    await ask(provider, el, 'What concrete grade?', 'en', signal);
    expect(tasks).toHaveLength(3);
    for (const task of tasks) expect('standin' in task).toBe(false);
  });

  it('is the template, with the reason, when the draft fails the schema', async () => {
    const f = finding({});
    const { provider } = model(() => ({ title: '' }));
    const draft = await draftIssue(provider, f, 'en', signal);
    expect(draft).toMatchObject({ value: issueTemplate(f, 'en'), by: 'template', failure: UNUSABLE });
    expect(draft.usage.calls).toBe(1);
  });

  it('carries the reason of a failed call', async () => {
    const f = finding({});
    const failed = () => new ModelCallError('budget_reached', 'The spending limit for the AI model is reached.', { spentUsd: 150, capUsd: 150 });
    const expected = { outcome: 'budget_reached', message: 'The spending limit for the AI model is reached.', spentUsd: 150, capUsd: 150 };
    const issue = await draftIssue(model(failed).provider, f, 'en', signal);
    expect(issue).toMatchObject({ value: issueTemplate(f, 'en'), by: 'template', failure: expected });
    expect(issue.usage.calls).toBe(0);
    const report = await draftReport(model(failed).provider, [run([f])], options, signal);
    expect(report).toMatchObject({ by: 'template', failure: expected });
    expect(report.usage.calls).toBe(0);
  });

  it('does not swallow a fault', async () => {
    const { provider } = model(() => new Error('bug'));
    await expect(draftIssue(provider, finding({}), 'en', signal)).rejects.toThrow('bug');
    await expect(draftReport(provider, [run([finding({})])], options, signal)).rejects.toThrow('bug');
  });
});

describe('the report draft', () => {
  const answer = { headline: 'A fine day.', safety: [], deviations: ['x'], progress: ['all match'], actions: ['Tell the engineer today.'] };
  const day = () => [run([own({ status: 'missing' })])];

  it('in English only the actions are the model’s', async () => {
    const { provider } = model(() => answer);
    const draft = await draftReport(provider, day(), options, signal);
    const template = reportTemplate(draft.facts, 'en');
    expect(draft.by).toBe('model');
    expect(draft.value).toEqual({ ...template, actions: ['Tell the engineer today.'] });
    expect(draft.value.headline).toBe(template.headline);
    expect(draft.value.progress).toEqual(template.progress);
  });

  it('in another language the model’s lines, the code’s counts', async () => {
    const { provider } = model(() => answer);
    const draft = await draftReport(provider, day(), { ...options, language: 'ta' }, signal);
    const template = reportTemplate(draft.facts, 'ta');
    expect(draft.by).toBe('model');
    expect(draft.value.deviations).toEqual(['x']);
    expect(draft.value.actions).toEqual(['Tell the engineer today.']);
    expect(draft.value.safety).toEqual([]);
    expect(draft.value.headline).toBe(template.headline);
    expect(draft.value.progress).toEqual(template.progress);
  });

  it('may not drop a line', async () => {
    const dropActions = model(() => ({ ...answer, actions: [] }));
    const en = await draftReport(dropActions.provider, day(), options, signal);
    expect(en).toMatchObject({ by: 'template', failure: UNUSABLE });
    expect(en.value).toEqual(reportTemplate(en.facts, 'en'));
    const dropDeviations = model(() => ({ ...answer, deviations: [] }));
    const ta = await draftReport(dropDeviations.provider, day(), { ...options, language: 'ta' }, signal);
    expect(ta).toMatchObject({ by: 'template', failure: UNUSABLE });
    expect(ta.value).toEqual(reportTemplate(ta.facts, 'ta'));
  });
});

describe('a question', () => {
  const el = (() => {
    const found = demoProject().elements.find((e) => e.id === 'COL-S0-C2');
    if (!found) throw new Error('demo element missing');
    return found;
  })();

  it('with an answer that cannot be used is a typed failure', async () => {
    for (const reply of [undefined, { answer: '' }, { answer: 'Probably M40.', cited: ['Made up'], unknown: false }]) {
      const { provider } = model(() => reply);
      const error = await ask(provider, el, 'What concrete grade?', 'en', signal).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ModelCallError);
      expect(error).toMatchObject({ outcome: 'invalid', message: 'The model’s answer could not be used.' });
    }
  });

  it('keeps the model’s own unknown', async () => {
    const { provider } = model(() => ({ answer: 'The data does not give it.', cited: [], unknown: true }));
    const reply = await ask(provider, el, 'What is the footing size?', 'en', signal);
    expect(reply.by).toBe('model');
    expect(reply.value.unknown).toBe(true);
  });

  it('has no stand-in answer in the source', () => {
    expect(readFileSync(new URL('./text.ts', import.meta.url), 'utf8')).not.toContain('Offline stand-in');
  });
});
