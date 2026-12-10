import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { DEMO_DEFECTS, demoProject } from '../../../../shared/demo';
import type { Finding, FindingStatus } from '../../../../shared/findings';
import { scoreCheck, type Score } from '../../check/score';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { shotPage } from '../draw/testing/shot';
import { AgentFold } from './AgentFold';
import { CheckDetails, Pegs } from './CheckDetails';
import type { JustMade } from './just-made';
import { resultOf } from './model';
import { RecordSheet } from './RecordSheet';
import { tally } from './tally';
import { run as makeRun } from './testing';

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

/** Three caught (D01, D04, D06), one flagged "cannot judge" (D08), four passed wrongly (D02, D03, D10, D11). */
function three(): { score: Score; findings: Finding[] } {
  n = 0;
  const ids = ['D01', 'D04', 'D06', 'D08', 'D02', 'D03', 'D10', 'D11'];
  const findings = [
    finding('D01', 'missing'),
    finding('D04', 'missing'),
    finding('D06', 'missing'),
    finding('D08', 'cannot_judge'),
    finding('D02', 'as_designed'),
    finding('D03', 'as_designed'),
    finding('D10', 'as_designed'),
    finding('D11', 'as_designed'),
  ];
  const defects = ids.map(defect);
  return { score: scoreCheck(findings, defects, new Set(defects.map((d) => d.elementId))), findings };
}

function render(node: ReturnType<typeof h>, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}
beforeAll(() => vi.stubGlobal('location', { origin: 'https://site.test' }));
afterAll(() => vi.unstubAllGlobals());

const hrefFor = (k: number) => `/checks/x?n=${k}`;
const count = (markup: string, needle: string): number => markup.split(needle).length - 1;

describe('tally', () => {
  it('adds up to the planted defects', () => {
    expect(tally(eight())).toMatchObject({ planted: 8, caught: 5, missed: 3, nj: 0, fa: 0, outside: 0 });
  });
  it('counts false alarms and the ones outside apart', () => {
    n = 0;
    const defects = [defect('D01'), defect('D02')];
    const fake = { ...finding('D10', 'missing'), elementId: 'COL-S0-A1' } as Finding;
    const score = scoreCheck([finding('D01', 'cannot_judge'), finding('D02', 'missing'), fake], defects, new Set(defects.map((d) => d.elementId)));
    expect(tally(score)).toMatchObject({ planted: 2, caught: 1, missed: 0, nj: 1, fa: 1 });
    const outside = eight();
    outside.notMarked = [defect('D07'), defect('D09')];
    expect(tally(outside)).toMatchObject({ planted: 8, outside: 2 });
  });
});

describe('Pegs', () => {
  const { score } = three();
  const markup = render(h(Pegs, { score }));

  it('is one image named by the product sentence', () => {
    expect(tally(score)).toMatchObject({ planted: 8, caught: 3, missed: 4, nj: 1 });
    expect(markup).toContain('<ul class="pegs" role="img"');
    expect(markup).toContain('8 defects were planted in this view: 3 caught, 4 missed, 1 not judged, 0 false alarms.');
    expect(render(h(Pegs, { score }), 'hi')).toContain('इस दृश्य में 8 कमियाँ जानबूझकर रखी गईं:');
  });

  it('holds eight pegs: three ticked, one broken, four crossed', () => {
    const pegs = markup.match(/<li class="peg[^"]*">.*?<\/li>/g) ?? [];
    expect(pegs).toHaveLength(8);
    expect(count(markup, 'class="peg ')).toBe(8);
    expect(pegs.slice(0, 3).every((p) => p.includes('is-hit') && p.includes('pg-tick'))).toBe(true);
    expect(pegs[3]).toContain('is-cj');
    expect(pegs[3]).not.toContain('<svg');
    expect(pegs.slice(4).every((p) => p.includes('is-miss') && p.includes('pg-cross'))).toBe(true);
  });

  it('holds no visible word and no digit', () => {
    const body = markup.replace(/<[^>]*>/g, '');
    expect(body).toBe('');
    const outside = markup.replace(/aria-label="[^"]*"/, '').replace(/viewBox="[^"]*"/g, '').replace(/ d="[^"]*"/g, '').replace(/ c[xy]="[^"]*"| r="[^"]*"|stroke-dasharray="[^"]*"/g, '');
    expect(outside).not.toMatch(/\d/);
  });
});

describe('CheckDetails', () => {
  const { score } = three();
  const eightScore = eight();

  it('opens the misses, closes the catches, and names each with what happened', () => {
    const markup = render(h(CheckDetails, { made: { score: eightScore }, hrefFor }));
    const folds = markup.match(/<button[^>]*class="fold-head"[^>]*>.*?<\/button>/g) ?? [];
    expect(folds).toHaveLength(2);
    expect(folds[0]).toContain('aria-expanded="true"');
    expect(folds[0]).toContain('3 missed');
    expect(folds[1]).toContain('aria-expanded="false"');
    expect(folds[1]).toContain('5 caught');
    expect(markup).toContain('Column C2, ground floor');
    expect(markup).toContain('Ground-floor column C2 was set out 400 mm off its grid line.');
    expect(count(markup, '<li><b>')).toBe(3);
    expect(markup).toContain('href="/checks/x?n=7"');
  });

  it('names the story in Hindi, or keeps the English marked lang="en"', () => {
    const hi = render(h(CheckDetails, { made: { score: eightScore }, hrefFor }), 'hi');
    expect(hi).toContain('भूतल का कॉलम C2 अपनी ग्रिड लाइन से 400 mm हटाकर रखा गया।');
    expect(hi).toContain('3 छूटीं');
    n = 0;
    const defects = [defect('D05')];
    const only = scoreCheck([finding('D05', 'as_designed')], defects, new Set([defects[0]!.elementId]));
    expect(render(h(CheckDetails, { made: { score: only }, hrefFor }), 'hi')).toContain('lang="en"');
  });

  it('puts the two notes above the pegs', () => {
    const made: JustMade = { score, notJudged: { hidden: 2, leftOut: 1 } };
    const markup = render(h(CheckDetails, { made, hrefFor }));
    const notes = markup.match(/<p class="rec-note">.*?<\/p>/g) ?? [];
    expect(notes).toHaveLength(2);
    expect(markup.indexOf(notes[0] ?? '')).toBeLessThan(markup.indexOf('class="pegs"'));
    expect(markup.indexOf(notes[1] ?? '')).toBeLessThan(markup.indexOf('class="pegs"'));
  });

  it('renders nothing at all with no made', () => {
    expect(render(h(CheckDetails, { hrefFor }))).toBe('');
    expect(render(h(CheckDetails, { made: {}, hrefFor }))).toBe('');
  });
});

describe('the Details of a check', () => {
  const { score, findings } = three();
  const sheet = (over: Parameters<typeof makeRun>[1], made?: JustMade, lang: UiLanguage = 'en') => {
    const r = makeRun(findings, over);
    return render(h(RecordSheet, { run: r, view: resultOf(r), base: '/checks/x', project: demoProject(), ...(made ? { made } : {}) }), lang);
  };

  it('holds the rows, then the pegs, then the closed fold for an agent, with no session id', () => {
    const markup = sheet({ source: 'virtual', mode: 'live' }, { score });
    const rows = markup.indexOf('>Check id<');
    const pegs = markup.indexOf('class="pegs"');
    const agent = markup.indexOf('Let an agent read these checks');
    expect(rows).toBeGreaterThanOrEqual(0);
    expect(rows).toBeLessThan(pegs);
    expect(pegs).toBeLessThan(agent);
    expect(markup).toMatch(/<button[^>]*aria-expanded="false"[^>]*>Let an agent read these checks/);
    expect(markup).not.toContain('Session id');
    expect(markup).not.toContain('/mcp');
    expect(sheet({ source: 'virtual', mode: 'live' }, { score }, 'hi')).toContain('किसी एजेंट को ये जाँचें पढ़ने दें');
  });

  it('has no pegs for a check not made on the virtual site, or made with no model', () => {
    expect(sheet({ source: 'upload', mode: 'live' }, { score })).not.toContain('class="pegs"');
    expect(sheet({ source: 'virtual', mode: 'standin' }, { score })).not.toContain('class="pegs"');
    expect(sheet({ source: 'virtual', mode: 'live' })).not.toContain('class="pegs"');
    expect(sheet({ source: 'upload', mode: 'live' })).toContain('Let an agent read these checks');
  });

  it('keeps the session id out of the page until asked, and the agent fold on its own is closed', () => {
    const markup = render(h(AgentFold));
    expect(markup).toContain('aria-expanded="false"');
    expect(markup).not.toContain('<code>');
  });
});

describe('the result does not carry them', () => {
  it('names none of the Details parts', () => {
    const source = readFileSync(resolve(process.cwd(), 'web/src/ui/result/ResultSheet.tsx'), 'utf8');
    for (const word of ['Pegs', 'tally', 'scoreLine', 'CheckDetails']) expect(source).not.toContain(word);
  });
});

describe('the still page', () => {
  it('writes check-details', () => {
    const { score } = three();
    const markup = render(
      h('div', { className: 'page go rec' }, h('div', { className: 'field' }, h(CheckDetails, { made: { score, notJudged: { hidden: 2, leftOut: 1 } }, hrefFor }), h(AgentFold))),
    );
    shotPage('check-details', markup, ['web/src/styles/system.css', 'web/src/ui/result/record.css']);
    expect(markup).toContain('class="pegs"');
  });
});
