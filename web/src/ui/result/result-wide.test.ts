import { createElement as h, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CheckRun, Mark } from '../../../../shared/api';
import { DEMO_DEFECTS, demoProject } from '../../../../shared/demo';
import type { Finding, FindingStatus } from '../../../../shared/findings';
import { scoreCheck } from '../../check/score';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { resultOf } from './model';
import { ResultWide } from './ResultWide';

vi.mock('../draw/useRunImage', () => ({ useRunImage: () => ({ state: 'ready', url: 'blob:picture' }) }));

let counter = 100;
function finding(n: number, status: FindingStatus, over: Partial<Finding> = {}): Finding {
  counter += 1;
  const deviation = status === 'missing' || status === 'shifted' || status === 'different';
  return {
    n,
    elementId: `E${counter}`,
    kind: 'column',
    label: `Column B${n} · second floor`,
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

const mark = (n: number): Mark => ({ n, elementId: `E${n}`, box: [0.55, 0.3, 0.58, 0.37], hull: [[0.55, 0.3], [0.58, 0.3], [0.58, 0.37], [0.55, 0.37]], area: 0.02, depth: 10 });

function run(findings: Finding[], over: Partial<CheckRun> = {}): CheckRun {
  return {
    id: 'x',
    createdAt: '2026-12-08T08:21:00Z',
    projectId: 'shanti-a',
    projectName: 'Shanti Residency Block A',
    anchorId: 'P1',
    source: 'upload',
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

const passes = (from: number, count: number): Finding[] => Array.from({ length: count }, (_, i) => finding(from + i, 'as_designed'));

/** Five need a person (51 the worst) and 70 seen built: 75 in all. */
const five = (): Finding[] => [
  finding(2, 'shifted', { confidence: 0.93 }),
  finding(19, 'missing', { confidence: 0.96 }),
  finding(51, 'missing', { confidence: 0.9 }),
  finding(56, 'cannot_judge', { confidence: 0.58, secondLook: 'disagreed', severity: 'high' }),
  finding(68, 'different', { confidence: 0.8, severity: 'medium' }),
  ...passes(200, 70),
];

function page(
  r: CheckRun,
  opts: { lang?: UiLanguage; open?: number; made?: object; connectTo?: string; notice?: ReactNode; evid?: ReactNode; children?: ReactNode } = {},
): string {
  const open = opts.open === undefined ? undefined : r.findings.find((f) => f.n === opts.open);
  const node = h(ResultWide, {
    run: r,
    project: demoProject(),
    view: resultOf(r),
    base: '/checks/x',
    ...(open ? { open } : {}),
    ...(opts.made ? { made: opts.made } : {}),
    ...(opts.connectTo ? { connectTo: opts.connectTo } : {}),
    ...(opts.notice ? { notice: opts.notice } : {}),
    ...(opts.evid ? { evid: opts.evid } : {}),
    ...(opts.children ? { children: opts.children } : {}),
  });
  return renderToStaticMarkup(h(LanguageProvider, { initial: opts.lang ?? 'en', children: node }));
}

const count = (markup: string, needle: string): number => markup.split(needle).length - 1;
const part = (markup: string, from: string, to: string): string => markup.slice(markup.indexOf(from), markup.indexOf(to, markup.indexOf(from)));
const side = (markup: string): string => markup.slice(markup.indexOf('<main'), markup.indexOf('</main>'));
const pane = (markup: string): string => markup.slice(markup.indexOf('class="wide-pic"'), markup.indexOf('<main'));

describe('measured', () => {
  const markup = page(run(five()));

  it('is one frame of two panes, the header and the way the picture was made on the left', () => {
    expect(markup).toContain('<div class="wide wx wx-result">');
    expect(markup).toContain('<div class="wide-pic">');
    const header = part(markup, '<header', '</header>');
    expect(header).toContain('class="hdr wx-hdr"');
    expect(header).toContain('Shanti Residency Block A');
    expect(header).toContain('P1 front, left corner');
    expect(pane(markup)).toMatch(/<div class="quiet-line"><p class="quiet"><span>Uploaded photo<\/span><span>gemini-3\.5-flash<\/span><span>96 s<\/span><span>₹3\.97<\/span><\/p><button type="button" class="ctl" aria-pressed="false">Show the drawing<\/button><\/div>/);
    expect(pane(markup)).not.toContain('wx-under');
    expect(markup).toContain('<main id="main" tabindex="-1" class="wide-side">');
  });

  it('answers in one line, says what is not claimed and shows the model line', () => {
    const right = side(markup);
    expect(right).toContain('<h1 class="answer">5 of 75 need a person</h1>');
    expect(right).toMatch(/<p class="rest"><span>70 seen built\.<\/span>/);
    expect(right).toContain('Position and size not checked.');
    expect(right).toContain('That is not a sign‑off.');
    expect(right).not.toContain('show no difference');
    expect(right).not.toContain('gemini-3.5-flash');
    expect(right).not.toContain('class="quiet');
  });

  it('lists the five worst first as one list, with no group headings', () => {
    const right = side(markup);
    expect(count(right, 'class="list-head"')).toBe(1);
    expect(right).toContain('Worst first, by severity');
    const head = right.slice(right.indexOf('class="list-head"'));
    const listHead = head.slice(0, head.indexOf('</div>'));
    expect(listHead).toContain('Second look');
    expect(listHead).not.toContain('Confidence');
    for (const slot of right.match(/<span class="row-conf">[^<]*<\/span>/g) ?? []) expect(slot).not.toMatch(/\d/);
    expect(count(right, 'class="row"')).toBe(5);
    expect(right).not.toContain('rg-group');
    expect(right.match(/<a href="([^"]+)" class="row"/)?.[1]).toBe('/checks/x?n=51');
    expect(right.indexOf('class="list-head"')).toBeLessThan(right.indexOf('class="row"'));
  });

  it('puts the list in the block that scrolls inside itself', () => {
    const rows = part(side(markup), '<div class="wx-rows">', 'wide-act');
    expect(count(rows, 'class="row"')).toBe(5);
  });

  it('has no foot band and no action under a list that needs a person', () => {
    expect(markup).not.toContain('<footer');
    expect(markup).not.toContain('wide-act');
  });

  it('opens the row of the open finding in place and leaves the others plain', () => {
    const open = page(run(five()), { open: 19 });
    const right = side(open);
    expect(count(right, 'aria-current="true"')).toBe(1);
    expect(count(right, 'class="row row--open"')).toBe(1);
    expect(open).toMatch(/<a href="\/checks\/x\?n=19" class="row row--open" aria-current="true" data-n="19">/);
    expect(count(right, 'class="row"')).toBe(4);
    expect(part(right, 'class="row row--open"', '</li>')).toContain('<span class="row-head">');
    expect(count(page(run(five())), 'row--open')).toBe(0);
  });

  it('puts the evidence of the open finding in the left pane, after the figure, and nothing when none is given', () => {
    const r = run(five());
    const withEvid = page(r, { open: 19, evid: h('p', { className: 'ev-cap' }, 'the evidence') });
    const left = pane(withEvid);
    expect(left).toContain('<section class="wx-evid"><p class="ev-cap">the evidence</p></section>');
    expect(left.indexOf('</figure>')).toBeLessThan(left.indexOf('wx-evid'));
    expect(side(withEvid)).not.toContain('wx-evid');
    expect(page(r, { open: 19 })).not.toContain('wx-evid');
    expect(page(r)).not.toContain('wx-evid');
  });

  it('puts what the open finding says (children) under the list, then the notice', () => {
    const markup2 = page(run(five()), { open: 19, children: h('section', { className: 'wx-find' }, 'the finding'), notice: h('p', { className: 'notice' }, 'Project could not be loaded.') });
    const right = side(markup2);
    expect(right.indexOf('class="row"')).toBeLessThan(right.indexOf('wx-find'));
    expect(right.endsWith('<p class="notice">Project could not be loaded.</p>')).toBe(true);
  });
});

describe('virtual site, just made', () => {
  const defects = ['D01', 'D04', 'D06'].map((id) => DEMO_DEFECTS.find((d) => d.id === id)!);
  const score = scoreCheck(
    defects.map((d, i) => finding(i + 1, 'missing', { elementId: d.elementId })),
    defects,
    new Set(defects.map((d) => d.elementId)),
  );
  const markup = page(run(five(), { source: 'virtual' } as Partial<CheckRun>), { made: { score } });

  it('says how the picture was made', () => {
    expect(pane(markup)).toMatch(/<div class="quiet-line"><p class="quiet"><span>Virtual site<\/span><span>gemini-3\.5-flash<\/span>/);
    expect(pane(markup)).toContain('capband capband--tight capband--sim');
  });

  it('draws the scorecard as a table in place of an open finding, and offers to check again', () => {
    const right = side(markup);
    expect(right).toContain('<section class="wx-score">');
    expect(right).toContain('<table class="tbl">');
    expect(right.indexOf('class="row"')).toBeLessThan(right.indexOf('wx-score'));
    const act = part(markup, '<div class="wide-act">', '</main>');
    expect(act).toMatch(/<a [^>]*class="btn2"[^>]*>Check again<\/a>/);
  });

  it('leaves the scorecard out when a finding is open', () => {
    expect(page(run(five(), { source: 'virtual' } as Partial<CheckRun>), { made: { score }, open: 19 })).not.toContain('wx-score');
  });
});

describe('hard', () => {
  const findings = [
    ...Array.from({ length: 8 }, (_, i) => finding(10 + i, 'missing', { confidence: 0.9 + i / 100 })),
    ...Array.from({ length: 3 }, (_, i) => finding(30 + i, 'cannot_judge', { confidence: 0.6, secondLook: 'disagreed', severity: 'high' })),
    ...Array.from({ length: 39 }, (_, i) => finding(100 + i, 'not_assessed')),
    ...passes(200, 26),
  ];
  const markup = page(run(findings, { firstLooks: { calls: 5, failed: 3 }, modelFailures: [{ message: 'The model did not answer in time.' }] } as Partial<CheckRun>));

  it('says how many were not assessed and why, with the way to check again', () => {
    const line = part(markup, 'class="rg-line gut"', '</div>');
    expect(line).toContain('<p>39 not assessed.</p>');
    expect(line).toMatch(/class="ctl"[^>]*>Check again</);
  });

  it('lists the eleven in one list, not by outcome', () => {
    expect(markup).not.toContain('rg-group');
    expect(count(markup, 'class="row"')).toBe(11);
  });

  it('keeps the not assessed in a list inside the scrolling block', () => {
    const rows = part(markup, '<div class="wx-rows">', '</main>');
    expect(rows).toContain('<details class="more rg-na gut"');
    expect(rows).toContain('<summary>The 39, by element</summary>');
    expect(rows).toContain('<p class="q">The model did not answer 3 of 5 calls.</p>');
  });
});

describe('nothing to review', () => {
  const markup = page(run(passes(200, 75)));

  it('says 0 of 75, shows no list head and no row', () => {
    expect(markup).toContain('<h1 class="answer">0 of 75 need a person</h1>');
    expect(markup).not.toContain('list-head');
    expect(markup).not.toContain('class="row"');
    expect(markup).toContain('wx-rows');
  });

  it('keeps the passes reachable by kind and offers another view', () => {
    expect(markup).toContain('<summary>75 seen built</summary>');
    const act = part(markup, '<div class="wide-act">', '</main>');
    expect(act).toMatch(/<a [^>]*class="btn"[^>]*href="\/a\/shanti-a\/P1"[^>]*>Check another view<\/a>|<a [^>]*href="\/a\/shanti-a\/P1"[^>]*class="btn"[^>]*>Check another view<\/a>/);
  });

  it('never says match', () => {
    expect(markup).not.toMatch(/\bmatch/i);
  });
});

describe('no model', () => {
  const markup = page(run([], { mode: 'standin', model: 'none', costInr: 0, durationMs: 0 } as Partial<CheckRun>));

  it('says no model is connected and that nothing looked, with no row and no model line', () => {
    expect(markup).toContain('<h1 class="answer">No AI model is connected.</h1>');
    expect(markup).toContain('<span>Nothing looked at this picture.</span>');
    expect(markup).not.toContain('class="row"');
    expect(markup).not.toContain('class="quiet');
    expect(markup).not.toContain('list-head');
    expect(markup).toMatch(/<p class="rg-legend gut">[^]*class="swatch[^]*Drawing<\/p>/);
  });

  it('offers to save the picture, and the way to connect only when it is given one', () => {
    const act = part(markup, '<div class="wide-act">', '</main>');
    expect(act).toMatch(/<button type="button" class="btn">Save picture<\/button>/);
    expect(act).not.toContain('How to connect a model');
    const connect = part(page(run([], { mode: 'standin' } as Partial<CheckRun>), { connectTo: '/privacy' }), '<div class="wide-act">', '</main>');
    expect(connect).toMatch(/class="btn2"[^>]*>How to connect a model</);
    expect(connect.indexOf('How to connect')).toBeLessThan(connect.indexOf('Save picture'));
  });
});

describe('in Hindi', () => {
  const markup = page(run(five()), { lang: 'hi' });

  it('says how the picture was made, the count and the place in Hindi', () => {
    expect(pane(markup)).toContain('अपलोड की गई फ़ोटो');
    expect(side(markup)).toContain('75 में से 5 को इंसान देखे');
    expect(part(markup, '<header', '</header>')).toContain('P1 सामने, बायाँ कोना');
  });
});
