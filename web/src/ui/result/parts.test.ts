import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { CheckRun } from '../../../../shared/api';
import { demoProject } from '../../../../shared/demo';
import type { Finding, FindingStatus } from '../../../../shared/findings';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { notAssessedWhy, resultOf } from './model';
import { FindingRow, NotAssessedLine, NotAssessedList, NotJudgedNotes, OutcomeGroups, RunLine, SameByKind } from './parts';

function render(node: ReactElement, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

let counter = 0;
function finding(status: FindingStatus, over: Partial<Finding> = {}): Finding {
  counter += 1;
  const deviation = status === 'missing' || status === 'shifted' || status === 'different';
  return {
    n: counter,
    elementId: `E${counter}`,
    kind: 'column',
    label: `Column B${counter} · second floor`,
    status,
    confidence: status === 'not_assessed' ? 0 : 0.95,
    note: '',
    severity: deviation ? 'high' : 'none',
    why: '',
    reference: '',
    secondLook: 'none',
    ...over,
  };
}
const many = (n: number, status: FindingStatus, over: Partial<Finding> = {}) => Array.from({ length: n }, () => finding(status, over));
const hrefFor = (n: number) => `/checks/x?n=${n}`;
const live = (findings: Finding[]): Pick<CheckRun, 'mode' | 'findings'> => ({ mode: 'live', findings });

/** The project's first column, which the finding names so that its key plan can be drawn. */
function onProject(f: Finding): Finding {
  const el = demoProject().elements.find((e) => e.kind === 'column');
  if (!el) throw new Error('the demo project has no column');
  return { ...f, elementId: el.id };
}

const b3 = (over: Partial<Finding> = {}): Finding => ({ ...finding('missing', { label: 'Column B3 · second floor', confidence: 0.96, n: 19 }), ...over });

describe('a row', () => {
  it('says what, where, the outcome and the second look, and draws the key plan', () => {
    const markup = render(h(FindingRow, { finding: onProject(b3({ secondLook: 'agreed' })), project: demoProject(), to: hrefFor(19) }));
    expect(markup).toMatch(/^<li><a href="\/checks\/x\?n=19" class="row">/);
    expect(markup).toContain('<span class="plate">19</span>');
    expect(markup).toContain('Column B3');
    expect(markup).toContain('second floor');
    expect(markup).toContain('<b>Not built</b>');
    expect(markup).toContain('<span class="row-conf">agree</span>');
    expect(markup.match(/<span class="row-conf">[^<]*<\/span>/)?.[0]).not.toMatch(/\d/);
    expect(markup).not.toContain('0.96');
    expect(markup).toContain('class="keyplan');
  });

  it('says it in Hindi', () => {
    const markup = render(h(FindingRow, { finding: onProject(b3({ secondLook: 'agreed' })), project: demoProject(), to: hrefFor(19) }), 'hi');
    expect(markup).toContain('कॉलम B3');
    expect(markup).toContain('दूसरी मंज़िल');
    expect(markup).toContain('<b>नहीं बना</b>');
    expect(markup).toContain('<span class="row-conf">सहमत</span>');
    expect(markup).not.toContain('0.96');
  });

  it('a row with a second look that disagreed says disagree, and with none has an empty slot', () => {
    expect(render(h(FindingRow, { finding: b3({ secondLook: 'disagreed' }), to: hrefFor(19) }))).toContain('<span class="row-conf">disagree</span>');
    const none = render(h(FindingRow, { finding: b3({ secondLook: 'none' }), to: hrefFor(19) }));
    expect(none).not.toContain('row-conf');
    expect(none).not.toContain('0.96');
  });

  it('a cannot judge row has the dashed plate', () => {
    expect(render(h(FindingRow, { finding: b3({ status: 'cannot_judge', confidence: 0.4 }), to: hrefFor(19) }))).toContain('plate plate--cannot');
  });

  it('a pass row has the plain plate', () => {
    expect(render(h(FindingRow, { finding: b3({ status: 'as_designed', severity: 'none' }), to: hrefFor(19) }))).toContain('plate plate--plain');
  });

  it('a not assessed row has the plain plate and no confidence', () => {
    const markup = render(h(FindingRow, { finding: b3({ status: 'not_assessed', confidence: 0, severity: 'none' }), to: hrefFor(19) }));
    expect(markup).toContain('plate plate--plain');
    expect(markup).not.toContain('row-conf');
  });

  it('a confirmed row shows the decision and no confidence', () => {
    const decision = { verdict: 'confirmed' as const, at: '2026-12-08T10:12:00Z' };
    const markup = render(h(FindingRow, { finding: b3({ decision }), to: hrefFor(19) }));
    expect(markup).toMatch(/row-conf">Confirmed /);
    expect(markup).not.toContain('0.96');
  });

  it('a dismissed row says false alarm', () => {
    const markup = render(h(FindingRow, { finding: b3({ decision: { verdict: 'dismissed', at: '2026-12-08T10:12:00Z' } }), to: hrefFor(19) }));
    expect(markup).toContain('row-conf">False alarm<');
    expect(markup).not.toContain('0.96');
  });

  it('without a project there is no key plan and nothing in its place', () => {
    const markup = render(h(FindingRow, { finding: b3(), to: hrefFor(19) }));
    expect(markup).not.toContain('keyplan');
    expect(markup).toContain('<span class="row-plan"></span>');
  });
});

describe('the not assessed line', () => {
  const why = { n: 39, failed: 3, calls: 5, reasons: ['The model service did not answer in time.'] };

  it('says how many calls went unanswered, gives the reason as English and offers to check again', () => {
    const markup = render(h(NotAssessedLine, { why, again: '/live/shanti-a/P1' }));
    expect(markup).toContain('39 not assessed: the model did not answer 3 of 5 calls.');
    expect(markup).toContain('<p class="q" lang="en">The model service did not answer in time.</p>');
    expect(markup).toContain('<a href="/live/shanti-a/P1" class="btn2">Check again</a>');
  });

  it('says only the count when there are no figures', () => {
    const markup = render(h(NotAssessedLine, { why: { n: 39, reasons: [] }, again: '/x' }));
    expect(markup).toContain('<p>39 not assessed</p>');
    expect(markup).not.toContain('did not answer');
  });

  it('is built from what a check stored', () => {
    const found = notAssessedWhy({ findings: many(39, 'not_assessed'), firstLooks: { calls: 5, failed: 3 }, modelFailures: [{ message: 'Timed out.' }] });
    expect(found).toEqual({ n: 39, failed: 3, calls: 5, reasons: ['Timed out.'] });
  });
});

const hard = () => [
  ...many(5, 'missing'),
  ...many(1, 'shifted', { severity: 'medium' }),
  ...many(1, 'different', { severity: 'medium' }),
  ...many(3, 'cannot_judge', { confidence: 0.4 }),
  finding('as_designed', { confidence: 0.55 }),
  ...many(39, 'not_assessed'),
  ...many(26, 'as_designed'),
];

describe('the groups', () => {
  it('the hard check gives a heading with its count for each outcome', () => {
    const view = resultOf(live(hard()));
    const markup = render(h(OutcomeGroups, { view, hrefFor }));
    const heads = [...markup.matchAll(/<h2 class="rg-group">([^<]*)<span>(\d+)<\/span><\/h2>/g)];
    expect(heads.map((m) => [m[1], Number(m[2])])).toEqual([
      ['Not built', 5],
      ['Out of position', 1],
      ['Differs from the drawing', 1],
      ['Cannot judge', 3],
      ['Seen built', 1],
    ]);
    expect(heads.reduce((s, m) => s + Number(m[2]), 0)).toBe(11);
  });

  it('the measured check gives none', () => {
    const view = resultOf(live([...many(5, 'missing'), ...many(70, 'as_designed')]));
    const markup = render(h(OutcomeGroups, { view, hrefFor }));
    expect(markup).not.toContain('rg-group');
    expect(markup.match(/<a /g)).toHaveLength(5);
  });
});

describe('the lists behind the counts', () => {
  it('not assessed: a list of links to each element', () => {
    const items = many(3, 'not_assessed');
    const markup = render(h(NotAssessedList, { items, hrefFor }));
    expect(markup).toContain('<details class="more rg-na gut">');
    expect(markup).toContain('3 not assessed');
    expect(markup.match(/<li>/g)).toHaveLength(3);
    expect(markup).toContain(`href="/checks/x?n=${items[0]?.n}"`);
  });

  it('not assessed: nothing when there are none', () => {
    expect(render(h(NotAssessedList, { items: [], hrefFor }))).toBe('');
  });

  it('by kind: the 70, each kind opening to its elements', () => {
    const passes = [...many(23, 'as_designed'), ...many(12, 'as_designed', { kind: 'beam' }), ...many(35, 'as_designed', { kind: 'slab' })];
    const view = resultOf(live([...many(5, 'missing'), ...passes]));
    const markup = render(h(SameByKind, { view, hrefFor }));
    expect(markup.startsWith('<details class="more gut"><summary>70 seen built</summary>')).toBe(true);
    expect(markup.match(/<details class="more rg-kind rg-na">/g)).toHaveLength(3);
    expect(markup.indexOf('35 slab bays')).toBeGreaterThan(-1);
    expect(markup.indexOf('35 slab bays')).toBeLessThan(markup.indexOf('23 columns'));
    expect(markup.match(/<a href="\/checks\/x\?n=\d+"/g)).toHaveLength(70);
  });

  it('by kind: nothing without passes', () => {
    expect(render(h(SameByKind, { view: resultOf(live(many(5, 'missing'))), hrefFor }))).toBe('');
  });
});

describe('the notes of a virtual check', () => {
  it('says what was hidden and what was left out', () => {
    const markup = render(h(NotJudgedNotes, { made: { notJudged: { hidden: 2, leftOut: 3 } } }));
    expect(markup.match(/class="rg-note q gut"/g)).toHaveLength(2);
    expect(markup).toContain('mostly hidden');
    expect(markup).toContain('did not fit');
  });

  it('says nothing for a count of none', () => {
    expect(render(h(NotJudgedNotes, { made: { notJudged: { hidden: 0, leftOut: 0 } } }))).toBe('');
    expect(render(h(NotJudgedNotes, {}))).toBe('');
  });
});

describe('the model line', () => {
  it('is three spans: the model, the time and the cost', () => {
    const run = { model: 'gemini-3.5-flash', durationMs: 96000, costInr: 3.97 } as CheckRun;
    expect(render(h(RunLine, { run }))).toBe('<p class="quiet"><span>gemini-3.5-flash</span><span>96 s</span><span>₹3.97</span></p>');
  });
});
