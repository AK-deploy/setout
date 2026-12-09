import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CheckRun, Mark } from '../../../../shared/api';
import { DEMO_DEFECTS, demoProject } from '../../../../shared/demo';
import type { Finding, FindingStatus } from '../../../../shared/findings';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { scoreCheck, type Score } from '../../check/score';
import { ResultPhone } from './ResultPhone';
import { ScorePhone, ScoreTable, tally } from './Scorecard';

vi.mock('../draw/useRunImage', () => ({ useRunImage: () => ({ state: 'ready', url: 'blob:picture' }) }));

const defect = (id: string) => {
  const d = DEMO_DEFECTS.find((x) => x.id === id);
  if (!d) throw new Error(`no defect ${id}`);
  return d;
};

const LABELS: Record<string, string> = {
  D01: 'Column B3 · second floor',
  D02: 'Column C2 · ground floor',
  D03: 'Beam C2-C3 · second floor',
  D04: 'Guardrail C1-C2 · second floor',
  D05: 'Guardrail A4-B4 · second floor',
  D06: 'Slab B2-C3 · second floor',
  D08: 'Chajja C2-C3 · ground floor',
  D10: 'Column A4 · first floor',
  D11: 'Starter bars B3 · second floor',
};
const KINDS: Record<string, Finding['kind']> = { D01: 'column', D02: 'column', D03: 'beam', D04: 'guardrail', D05: 'guardrail', D06: 'slab', D08: 'chajja', D10: 'column', D11: 'starter_bars' };

let n = 0;
function finding(id: string, status: FindingStatus, confidence = 0.95): Finding {
  n += 1;
  return {
    n,
    elementId: defect(id).elementId,
    kind: KINDS[id] ?? 'column',
    label: LABELS[id] ?? 'Column A1 · ground floor',
    status,
    confidence,
    box: [0.554, 0.309, 0.571, 0.361],
    note: '',
    severity: status === 'as_designed' ? 'none' : 'high',
    why: '',
    reference: '',
    secondLook: 'none',
  } as unknown as Finding;
}

/** Five caught (D01, D04, D06, D08, D11), three passed wrongly (D02, D03, D10): eight planted, all in the check. */
function eight(): Score {
  n = 0;
  const found = ['D01', 'D04', 'D06', 'D08', 'D11'].map((id) => finding(id, 'missing'));
  const passed = ['D02', 'D03', 'D10'].map((id) => finding(id, 'as_designed'));
  const defects = ['D01', 'D04', 'D06', 'D08', 'D11', 'D02', 'D03', 'D10'].map(defect);
  return scoreCheck([...found, ...passed], defects, new Set(defects.map((d) => d.elementId)));
}

function render(node: ReturnType<typeof h>, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}
const phone = (score: Score, lang: UiLanguage = 'en') => render(h(ScorePhone, { score, hrefFor: (k: number) => `/checks/x?n=${k}` }), lang);
const table = (score: Score, lang: UiLanguage = 'en') => render(h(ScoreTable, { score }), lang);
const count = (markup: string, needle: string): number => markup.split(needle).length - 1;

describe('the scorecard sentence', () => {
  it('adds up, with its denominator', () => {
    const score = eight();
    expect(tally(score)).toMatchObject({ planted: 8, caught: 5, missed: 3, nj: 0, fa: 0, outside: 0 });
    expect(phone(score)).toContain('<p>8 defects were planted in this view: 5 caught, 3 missed, 0 not judged, 0 false alarms.</p>');
  });
});

describe('the misses are open and named', () => {
  const markup = phone(eight());
  const details = markup.match(/<details[^>]*>.*?<\/details>/g) ?? [];

  it('opens the misses first and closes the catches', () => {
    expect(details).toHaveLength(2);
    expect(details[0]).toMatch(/^<details class="more" open="">/);
    expect(details[0]).toContain('<summary>3 missed</summary>');
    expect(details[1]).not.toContain('open=""');
    expect(details[1]).toContain('<summary>5 caught</summary>');
  });

  it('names each miss and says what happened', () => {
    expect(details[0]).toContain('Column C2, ground floor');
    expect(details[0]).toContain('Ground-floor column C2 was set out 400 mm off its grid line.');
    expect(count(details[0] ?? '', '<li>')).toBe(3);
    expect(count(details[1] ?? '', '<li>')).toBe(5);
  });

  it('links to the finding and shows no percentage, grade or tick', () => {
    expect(markup).toContain('href="/checks/x?n=7"');
    expect(markup).not.toMatch(/%|✓|✔|grade/);
  });

  it('has no details for a zero count', () => {
    n = 0;
    const defects = [defect('D01'), defect('D02')];
    const only = scoreCheck([finding('D01', 'missing'), finding('D02', 'missing')], defects, new Set(defects.map((d) => d.elementId)));
    const text = phone(only);
    expect(text).not.toContain('missed</summary>');
    expect(text).toContain('2 caught');
    expect(text).not.toContain('not judged</summary>');
    expect(text).not.toContain('false alarms</summary>');
  });
});

describe('not judged and false alarms', () => {
  it('open on their own lines, as links', () => {
    n = 0;
    const defects = [defect('D01'), defect('D02')];
    const flagged = finding('D01', 'cannot_judge');
    const fake = { ...finding('D10', 'missing'), elementId: 'COL-S0-A1' } as Finding;
    const score = scoreCheck([flagged, finding('D02', 'missing'), fake], defects, new Set(defects.map((d) => d.elementId)));
    const markup = phone(score);
    expect(tally(score)).toMatchObject({ planted: 2, caught: 1, missed: 0, nj: 1, fa: 1 });
    expect(markup).toContain('<summary>1 not judged</summary>');
    expect(markup).toContain('<summary>1 false alarms</summary>');
    expect(markup).toContain('href="/checks/x?n=3"');
  });
});

describe('in Hindi', () => {
  it('says the counts and the eight known stories in Hindi', () => {
    const markup = phone(eight(), 'hi');
    expect(markup).toContain('<summary>3 छूटीं</summary>');
    expect(markup).toContain('<summary>5 पकड़ी गईं</summary>');
    expect(markup).toContain('भूतल का कॉलम C2 अपनी ग्रिड लाइन से 400 mm हटाकर रखा गया।');
    expect(markup).not.toContain('lang="en"');
  });

  it('keeps the English of a defect with no Hindi, marked lang="en"', () => {
    n = 0;
    const defects = [defect('D05')];
    const score = scoreCheck([finding('D05', 'missing')], defects, new Set([defects[0]!.elementId]));
    const markup = phone(score, 'hi');
    expect(markup).toContain('<span lang="en">No guardrail along edge A4-B4 of the working slab.</span>');
  });
});

describe('outside the check', () => {
  it('is said in its own sentence and is not in the denominator', () => {
    const score = eight();
    score.notMarked = [defect('D07'), defect('D09')];
    expect(tally(score).planted).toBe(8);
    const markup = phone(score);
    expect(markup).toContain('<p class="q">2 more planted defects are in view but outside what this check covered.');
    expect(markup).toContain('8 defects were planted');
    expect(table(score)).toContain('2 more planted defects are in view but outside what this check covered.');
  });

  it('is not said when nothing is outside', () => {
    expect(phone(eight())).not.toContain('outside what this check covered');
  });
});

describe('the table', () => {
  const markup = table(eight());

  it('has five rows with their counts', () => {
    expect(count(markup, '<th scope="row">')).toBe(5);
    expect([...markup.matchAll(/<td class="n">(\d+)<\/td>/g)].map((m) => m[1])).toEqual(['8', '5', '3', '0', '0']);
    expect(markup).toContain('<h2>Scorecard for this view</h2>');
  });

  it('puts a plate per caught finding in the Caught row', () => {
    const row = markup.match(/<th scope="row">Caught.*?<\/th>/)?.[0] ?? '';
    expect(count(row, 'class="plate"')).toBe(5);
    expect(count(markup, 'class="plate"')).toBe(5);
  });

  it('notes each miss, with the confidence band and what it rests on, and no number', () => {
    expect(count(markup, '<tr class="note">')).toBe(1);
    const note = markup.match(/<tr class="note">.*?<\/tr>/)?.[0] ?? '';
    expect(count(note, '<li>')).toBe(3);
    expect(note.match(/<li>.*?<\/li>/g)?.every((li) => li.endsWith('Confidence high: seen by eye.</li>'))).toBe(true);
    expect(markup).not.toContain('0.95');
    expect(markup).not.toContain('Passed at');
  });

  it('has no note row without a miss', () => {
    n = 0;
    const defects = [defect('D01')];
    const score = scoreCheck([finding('D01', 'missing')], defects, new Set([defects[0]!.elementId]));
    expect(table(score)).not.toContain('class="note"');
  });
});

// The scorecard on the check page

const mark = (k: number): Mark => ({ n: k, elementId: `E${k}`, box: [0.55, 0.3, 0.58, 0.37], hull: [[0.55, 0.3], [0.58, 0.3], [0.58, 0.37], [0.55, 0.37]], area: 0.02, depth: 10 });

function run(score: Score, over: Partial<CheckRun> = {}): CheckRun {
  const findings = [...score.caught, ...score.missed].map((x) => x.finding);
  return {
    id: 'x',
    createdAt: '2026-12-08T08:21:00Z',
    projectId: 'shanti-a',
    projectName: 'Shanti Residency Block A',
    anchorId: 'P1',
    source: 'virtual',
    mode: 'live',
    model: 'gemini-3.5-flash',
    appVersion: '1',
    durationMs: 96000,
    usage: { inputTokens: 1, outputTokens: 1 },
    costUsd: 0.05,
    costInr: 3.97,
    width: 1200,
    height: 900,
    marks: findings.map((f) => mark(f.n)),
    findings,
    warnings: [],
    hashes: { photo: 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90', design: 'f'.repeat(64) },
    images: { photo: '/api/checks/x/image/photo', design: '/api/checks/x/image/design' },
    view: { focalPx: 1800, atM: 6, eye: [4, -3], towards: [0, 1], outlineErrorCm: 16.9 },
    ...over,
  } as unknown as CheckRun;
}

describe('wired into the result', () => {
  const score = eight();
  const page = (r: CheckRun, made?: { score: Score }) =>
    render(h(ResultPhone, { run: r, base: '/checks/x', project: demoProject(), ...(made ? { made } : {}) }));

  it('holds the scorecard for a virtual check just made', () => {
    expect(page(run(score), { score })).toContain('class="rg-score gut"');
  });

  it('holds none for a check with no model, a photograph, or nothing handed over', () => {
    expect(page(run(score, { mode: 'standin', findings: [] }), { score })).not.toContain('rg-score');
    expect(page(run(score, { source: 'upload' }), { score })).not.toContain('rg-score');
    expect(page(run(score))).not.toContain('rg-score');
  });
});
