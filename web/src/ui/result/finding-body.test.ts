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
    expect(markup).toContain('<p class="conf">Confidence high: seen by eye.</p>');
    expect(markup).toContain('<p class="conf">Two looks agree</p>');
    expect(markup).not.toContain('0.96');
    expect(markup).toContain('class="keyplan');
    expect(markup).toContain('kp-mark"');
    expect(markup).not.toContain('f-line');
  });

  it('holds the name, the place, the outcome, the confidence and the looks, in that order, in one block with the plan at 128', () => {
    const elem = markup.slice(markup.indexOf('<div class="elem f-top gut"'), markup.indexOf('<figure'));
    const order = ['<h1 class="name">', '<p class="q">', '<p class="outcome">', 'Confidence high: seen by eye.', 'Two looks agree', 'class="keyplan'].map((s) => elem.indexOf(s));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(elem).not.toContain('Decided by');
    expect(elem).toMatch(/<svg class="keyplan[^"]*" width="128"/);
  });

  it('draws the site and the drawing side by side, with their tabs, and no switch', () => {
    expect(markup).not.toContain('class="switch');
    expect(markup).not.toContain('aria-pressed');
    expect(markup).not.toContain('f-switch');
    const pair = markup.slice(markup.indexOf('<div class="pair"'), markup.indexOf('</figure>'));
    expect(count(pair, 'class="ev"')).toBe(2);
    const tabs = [...pair.matchAll(/class="ev-tab"[^>]*>([^<]*)</g)].map((m) => m[1]);
    expect(tabs).toEqual(['Site', 'Drawing']);
  });

  it('has one plain caption', () => {
    expect(markup).toContain('<figcaption class="ev-cap gut"><span>Ring: where the drawing puts it, within about 17 cm.</span></figcaption>');
  });

  it('attributes the model and the rule table', () => {
    expect(markup).toContain('gemini-3.5-flash saw:');
    expect(markup).toContain(`<q lang="en">${NOTE}</q>`);
    expect(markup).toContain('From the rule table:');
    expect(markup).toContain('<b>High severity.</b>');
    expect(markup).toContain(`<span class="said-why"><span>${WHY}</span></span>`);
    expect(markup).toContain('<span class="said-std">IS 456:2000, IS 13920:2016</span>');
    expect(markup).not.toContain('f-std');
    expect(markup).not.toContain('f-said');
  });

  it('closes with the sources: how it was decided, the standards by full name, then the record', () => {
    const more = markup.slice(markup.indexOf('<details'));
    expect(more).toContain('<details class="more gut more--end">');
    expect(more).toContain('<summary>Sources and record</summary>');
    expect(count(more, '<dt>')).toBe(9);
    expect(more.indexOf('<dt>')).toBe(more.indexOf('<dt>Decided by</dt>'));
    expect(more).toContain('<dt>Decided by</dt><dd>Two looks at a close-up of this element. Code does not measure position or size from a photo.</dd>');
    expect(more).toContain('<dt>Standard</dt><dd><span>IS 456:2000 (plain and reinforced concrete)</span></dd><dt>Standard</dt><dd><span>IS 13920:2016 (ductile detailing)</span></dd>');
    expect(more.indexOf('<dt>Standard</dt>')).toBeLessThan(more.indexOf('<dt>Element record</dt>'));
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
    expect(markup).toContain('भरोसा ऊँचा: आँख से देखा।');
    expect(markup).toContain('दोनों जाँच सहमत');
    expect(markup).toContain('<dt>मानक</dt>');
    expect(markup).not.toContain('0.96');
    expect(markup).toContain('नियम तालिका से:');
    expect(markup).toContain('<b>गंभीर।</b>');
    expect(markup).toContain(CODE_TABLE_HI[WHY]!);
    expect(markup).not.toContain(WHY);
    expect(markup).toContain('<span class="said-std">IS 456:2000, IS 13920:2016</span>');
    expect(markup).toContain(`<q lang="en">${NOTE}</q>`);
  });
});

describe('cannot judge', () => {
  const markup = page(run(five()), 56);

  it('marks the plate, the confidence, the second look, the strip and gives its reason once', () => {
    expect(markup).toMatch(/<p class="outcome"><span class="plate plate--cannot">56<\/span>Cannot judge<\/p>/);
    expect(markup).toContain('<p class="conf">Confidence low: seen by eye.</p>');
    expect(markup).toContain('<p class="conf">Two looks disagree</p>');
    expect(markup).not.toContain('0.58');
    expect(count(markup, '<p class="f-line gut"')).toBe(1);
    expect(markup).toContain(`<p class="f-line gut">${HANDOFF_REASON.looks_not_settled}</p>`);
    expect(markup).toMatch(/data-cannot=""[^>]*><span>56<\/span>/);
  });

  it('puts only the first sentence of the reason in the rule table line', () => {
    expect(markup).toContain('A column may not be there.');
    expect(markup).not.toContain('so this is not flagged');
  });
});

describe('a second look that settled nothing', () => {
  it('says the not-settled sentence in a paragraph that may wrap, under the confidence line', () => {
    const markup = page(run([flagged({ secondLook: 'unsure' })]), 19);
    const sentence = 'The two looks did not both see a deviation, so no flag is raised and no pass is given.';
    expect(markup).toContain(`<p class="conf conf--wrap">${sentence}</p>`);
    expect(markup.indexOf('Confidence high: seen by eye.')).toBeLessThan(markup.indexOf('conf--wrap'));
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
    expect(markup).not.toContain('<dt>Decided by</dt>');
    expect(markup).not.toContain('Confidence');
    expect(markup).not.toContain('0.95');
    expect(count(markup, 'f-line')).toBe(0);
    expect(markup).not.toContain('aria-current');
    expect(markup).toContain('kp-mark-plain');
    expect(markup).not.toContain('saw:');
    expect(markup).not.toContain('From the rule table:');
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
    expect(markup).toContain('<figcaption class="ev-cap gut"><span>Ring: where the drawing puts it.</span> <span>Exact in a simulated view.</span></figcaption>');
    const tabs = [...markup.matchAll(/class="ev-tab"[^>]*>([^<]*)</g)].map((m) => m[1]);
    expect(tabs).toEqual(['Simulated site', 'Drawing']);
    expect(markup).toContain('<dt>Picture, SHA-256</dt>');
    expect(markup).not.toContain('Photo region');
    expect(count(markup, '<dt>')).toBe(8);
  });
});

describe('no project', () => {
  it('has no key plan and nothing in its place', () => {
    const markup = page(run(five()), 19, { project: false });
    expect(markup).not.toContain('keyplan');
    expect(markup).toMatch(/<div class="elem f-top gut" data-outcome="missing"><div>.*<\/div><\/div>/);
  });
});
