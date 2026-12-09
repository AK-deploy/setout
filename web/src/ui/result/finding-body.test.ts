import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CheckRun, Mark } from '../../../../shared/api';
import { demoProject } from '../../../../shared/demo';
import { HANDOFF_REASON, type Finding, type FindingStatus } from '../../../../shared/findings';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { FindingBody } from './FindingBody';
import { resultOf } from './model';
import { CODE_TABLE_HI } from './text';

vi.mock('../draw/useRunImage', () => ({ useRunImage: () => ({ state: 'ready', url: 'blob:picture' }) }));

const NOTE = 'no column inside the outline, sky and the far guardrail show through';
const WHY = 'A column that is not there leaves the beams and slab above it without their support. Stop loading that bay until the structural engineer has seen it.';

function finding(n: number, status: FindingStatus, over: Partial<Finding> = {}): Finding {
  const deviation = status === 'missing' || status === 'shifted' || status === 'different';
  return {
    n,
    elementId: 'COL-S2-B3',
    kind: 'column',
    label: 'Column B3 · second floor',
    status,
    confidence: status === 'not_assessed' ? 0 : 0.95,
    box: [0.554, 0.309, 0.571, 0.361],
    note: '',
    severity: deviation ? 'high' : 'none',
    why: '',
    reference: '',
    secondLook: 'none',
    ...over,
  };
}

const flagged = (over: Partial<Finding> = {}): Finding =>
  finding(19, 'missing', {
    confidence: 0.96,
    note: NOTE,
    why: WHY,
    reference: 'IS 456:2000 (plain and reinforced concrete); IS 13920:2016 (ductile detailing)',
    secondLook: 'agreed',
    ...over,
  });

const cannotJudge = (): Finding =>
  finding(56, 'cannot_judge', {
    confidence: 0.58,
    secondLook: 'disagreed',
    severity: 'high',
    why: 'A column may not be there. The two looks did not agree, so this is not flagged.',
    reference: 'IS 456:2000 (plain and reinforced concrete)',
  });

const mark = (n: number): Mark => ({ n, elementId: 'COL-S2-B3', box: [0.55, 0.3, 0.58, 0.37], hull: [[0.55, 0.3], [0.58, 0.3], [0.58, 0.37], [0.55, 0.37]], area: 0.02, depth: 10 });

function run(findings: Finding[], over: Partial<CheckRun> = {}): CheckRun {
  return {
    id: 'x',
    createdAt: '2026-12-08T08:21:00Z',
    projectId: 'shanti-a',
    projectName: 'Shanti',
    anchorId: 'P1',
    source: 'upload',
    mode: 'live',
    model: 'gemini-3.5-flash',
    appVersion: '1',
    durationMs: 9000,
    usage: { inputTokens: 1, outputTokens: 1 },
    costUsd: 0.01,
    costInr: 0.86,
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

const five = (): Finding[] => [flagged(), finding(51, 'missing'), finding(2, 'shifted', { confidence: 0.9 }), cannotJudge(), finding(68, 'different', { confidence: 0.8 })];

function page(r: CheckRun, n: number, opts: { lang?: UiLanguage; project?: boolean } = {}): string {
  const f = r.findings.find((x) => x.n === n);
  if (!f) throw new Error(`no finding ${n}`);
  const body = h(FindingBody, { run: r, finding: f, project: opts.project === false ? undefined : demoProject(), view: resultOf(r), base: '/checks/x' });
  return renderToStaticMarkup(h(LanguageProvider, { initial: opts.lang ?? 'en', children: body }));
}

const count = (markup: string, needle: string): number => markup.split(needle).length - 1;

describe('flagged', () => {
  const markup = page(run(five()), 19);

  it('has the back link and the strip in review order with the open number marked', () => {
    expect(markup).toMatch(/<a href="\/checks\/x" class="f-back" aria-label="Back">/);
    expect(markup).toContain('stroke="currentColor"');
    expect(markup).not.toMatch(/stroke="#/);
    const strip = markup.slice(markup.indexOf('<nav class="strip"'), markup.indexOf('</nav>'));
    expect(count(strip, '<a ')).toBe(5);
    expect([...strip.matchAll(/<span>(\d+)<\/span>/g)].map((m) => m[1])).toEqual(['68', '2', '51', '19', '56']);
    expect(strip).toMatch(/aria-current="true"[^>]*><span>19<\/span>/);
    expect(count(strip, 'aria-current')).toBe(1);
  });

  it('names the element, says the outcome, the confidence and the second look, and draws the key plan', () => {
    expect(markup).toContain('<h1 class="name">Column B3</h1>');
    expect(markup).toContain('second floor');
    expect(markup).toMatch(/<p class="outcome">Not built<\/p>/);
    expect(markup).toContain('data-outcome="missing"');
    expect(markup).toContain('<p class="conf">Confidence high: seen by eye, two looks agree.</p>');
    expect(markup).toContain('Decided by:');
    expect(markup).toContain('Two looks at a close-up of this element. Code does not measure position or size from a photo.');
    expect(markup).not.toContain('0.96');
    expect(markup).toContain('class="keyplan');
    expect(markup).toContain('kp-mark"');
    expect(markup).not.toContain('f-line');
  });

  it('draws the evidence with its switch and caption', () => {
    expect(markup).toContain('draw-evidence');
    expect(markup).toContain('class="f-switch gut"');
    expect(markup).toContain('Ring: where the drawing puts it, within about 17 cm.');
  });

  it('attributes the model and the code table', () => {
    expect(markup).toContain('gemini-3.5-flash saw:');
    expect(markup).toContain(`<q lang="en">${NOTE}</q>`);
    expect(markup).toContain('From the code table:');
    expect(markup).toContain('<b>High severity.</b>');
    expect(markup).toContain(WHY);
    expect(count(markup, 'class="f-std"')).toBe(2);
    expect(markup).toContain('IS 13920:2016 (ductile detailing)');
  });

  it('closes with the sources, six rows', () => {
    const more = markup.slice(markup.indexOf('<details'));
    expect(more).toContain('<summary>Sources and record</summary>');
    expect(count(more, '<dt>')).toBe(6);
    expect(more).toContain('<dt>Element record</dt><dd>COL-S2-B3</dd>');
    expect(more).toContain('<dt>Photo region</dt><dd>665, 278 to 685, 325 px</dd>');
    expect(more).toContain('<dt>Photo SHA-256</dt>');
    expect(more).toContain('<dd>a1b2c3d4…6d7e8f90</dd>');
    expect(more).toContain('<dt>Model</dt><dd>gemini-3.5-flash</dd>');
    expect(more).toContain('<dt>Cost of the check</dt><dd>');
  });
});

describe('flagged, in Hindi', () => {
  const markup = page(run(five()), 19, { lang: 'hi' });

  it('says it in Hindi, the model in English', () => {
    expect(markup).toContain('कॉलम B3');
    expect(markup).toContain('दूसरी मंज़िल');
    expect(markup).toContain('नहीं बना');
    expect(markup).toContain('भरोसा ऊँचा: आँख से देखा, दोनों जाँच सहमत।');
    expect(markup).not.toContain('0.96');
    expect(markup).toContain('IS कोड की टेबल से:');
    expect(markup).toContain('<b>गंभीर।</b>');
    expect(markup).toContain(CODE_TABLE_HI[WHY]!);
    expect(markup).not.toContain(WHY);
    expect(markup).toContain(`<q lang="en">${NOTE}</q>`);
  });
});

describe('cannot judge', () => {
  const markup = page(run(five()), 56);

  it('marks the plate, the confidence, the second look, the strip and gives its reason once', () => {
    expect(markup).toMatch(/<p class="outcome"><span class="plate plate--cannot">56<\/span>Cannot judge<\/p>/);
    expect(markup).toContain('Confidence low: seen by eye, two looks disagree.');
    expect(markup).not.toContain('0.58');
    expect(count(markup, '<p class="f-line gut"')).toBe(1);
    expect(markup).toContain(`<p class="f-line gut">${HANDOFF_REASON.looks_not_settled}</p>`);
    expect(markup).toMatch(/data-cannot=""[^>]*><span>56<\/span>/);
  });

  it('puts only the first sentence of the reason in the code table line', () => {
    expect(markup).toContain('A column may not be there.');
    expect(markup).not.toContain('so this is not flagged');
  });
});

describe('one look', () => {
  it('says there was no second look and gives no line', () => {
    const r = run([flagged({ secondLook: 'none' })]);
    const markup = page(r, 19);
    expect(markup).toContain('No second look');
    expect(markup).not.toContain('f-line');
  });
});

describe('a pass', () => {
  const pass = finding(18, 'as_designed', { confidence: 0.95 });
  const r = run([flagged(), pass]);

  it('says seen built, what was not checked, the outline sentence and what it rests on, and is not in the strip', () => {
    const markup = page(r, 18);
    expect(markup).toMatch(/<p class="outcome">Seen built<\/p>/);
    expect(markup).toContain('Seen built. Position and size not checked from this photo.');
    expect(markup).toContain('The outline is placed within about 17 cm, so a smaller shift cannot be seen here even by eye.');
    expect(markup).toContain('Decided by:');
    expect(markup).not.toContain('Confidence');
    expect(markup).not.toContain('0.95');
    expect(count(markup, 'f-line')).toBe(0);
    expect(markup).not.toContain('aria-current');
    expect(markup).toContain('kp-mark-plain');
    expect(markup).not.toContain('saw:');
    expect(markup).not.toContain('From the code table:');
  });

  it('has no outline sentence on a check with no view', () => {
    const markup = page(run([flagged(), pass], { view: undefined }), 18);
    expect(markup).not.toContain('f-line');
    expect(markup).not.toContain('Ring:');
  });
});

describe('a stored shifted finding', () => {
  it('keeps its word and shows no offset figure', () => {
    const r = run([flagged(), finding(2, 'shifted', { confidence: 0.9, offsetCm: 40, direction: 'left' } as Partial<Finding>)]);
    const markup = page(r, 2);
    expect(markup).toContain('Out of position');
    expect(markup).not.toContain('40');
    expect(markup).not.toContain('0.9');
    expect(markup).toContain('Confidence high:');
  });
});

describe('not assessed', () => {
  it('says so with the reason and no confidence or attribution', () => {
    const r = run([flagged(), finding(30, 'not_assessed')]);
    const markup = page(r, 30);
    expect(markup).toContain('Not assessed');
    expect(markup).not.toContain('class="conf"');
    expect(markup).not.toContain('class="said');
    expect(markup).toContain(`<p class="f-line gut">${HANDOFF_REASON.not_assessed}</p>`);
  });
});

describe('the virtual site', () => {
  const markup = page(run([flagged()], { source: 'virtual', view: { focalPx: 1800, atM: 6, eye: [4, -3], towards: [0, 1] } }), 19);

  it('says the picture is simulated, labels the hash as a picture and has no region row', () => {
    expect(markup).toContain('<figcaption class="f-cap q gut">Simulated site, drawn by code, not a photo.</figcaption>');
    expect(markup).toContain('<dt>Picture, SHA-256</dt>');
    expect(markup).not.toContain('Photo region');
    expect(markup).not.toContain('Ring:');
    expect(count(markup, '<dt>')).toBe(5);
  });
});

describe('no project', () => {
  it('has no key plan and nothing in its place', () => {
    const markup = page(run(five()), 19, { project: false });
    expect(markup).not.toContain('keyplan');
    expect(markup).toMatch(/<div class="f-top gut" data-outcome="missing"><div>.*<\/div><\/div>/);
  });
});
