import { createElement as h, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CheckRun, Mark } from '../../../../shared/api';
import { demoProject } from '../../../../shared/demo';
import type { Finding, FindingStatus } from '../../../../shared/findings';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { sendingLinks } from '../sending/links';
import { ResultPhone } from './ResultPhone';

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

function page(r: CheckRun, opts: { lang?: UiLanguage; project?: boolean; reportReady?: boolean; connectTo?: string; notice?: ReactNode } = {}): string {
  const node = h(ResultPhone, {
    run: r,
    base: '/checks/x',
    ...(opts.project === false ? {} : { project: demoProject() }),
    ...(opts.reportReady !== undefined ? { reportReady: opts.reportReady } : {}),
    ...(opts.connectTo ? { connectTo: opts.connectTo } : {}),
    ...(opts.notice ? { notice: opts.notice } : {}),
  });
  return renderToStaticMarkup(h(LanguageProvider, { initial: opts.lang ?? 'en', children: node }));
}

const count = (markup: string, needle: string): number => markup.split(needle).length - 1;
const foot = (markup: string): string => markup.slice(markup.indexOf('<footer'), markup.indexOf('</footer>'));
const decision = (verdict: 'confirmed' | 'dismissed') => ({ verdict, at: '2026-12-08T09:00:00Z' }) as const;

describe('measured', () => {
  const markup = page(run(five()));

  it('answers in one line and says what is not claimed', () => {
    expect(markup).toContain('<h1 class="answer">5 of 75 need a person</h1>');
    const rest = markup.match(/<p class="rest">.*?<\/p>/)?.[0] ?? '';
    expect(rest).toContain('70 seen built.');
    expect(rest).toContain('Position and size not checked.');
    expect(rest).not.toMatch(/sign.off/);
    expect(markup.split('Position and size not checked.')).toHaveLength(2);
    expect(markup).not.toContain('show no difference');
  });

  it('names the project and the sheet in the header', () => {
    const header = markup.slice(markup.indexOf('<header'), markup.indexOf('</header>'));
    expect(header).toContain('class="hdr"');
    expect(header).toContain('Shanti Residency Block A');
    expect(header).toContain('P1 front, left corner');
  });

  it('lists the five worst first, each its own page', () => {
    expect(count(markup, 'class="list-head"')).toBe(1);
    const head = markup.slice(markup.indexOf('class="list-head"'));
    const listHead = head.slice(0, head.indexOf('</div>'));
    expect(listHead).toContain('Worst first, by severity');
    expect(listHead).toContain('Second look');
    expect(listHead).not.toContain('Confidence');
    expect(count(markup, 'class="row"')).toBe(5);
    expect(markup.match(/<a href="([^"]+)" class="row"/)?.[1]).toBe('/checks/x?n=51');
  });

  it('puts the one action in the foot, to the worst', () => {
    const band = foot(markup);
    expect(count(band, 'class="btn"')).toBe(1);
    expect(band).toContain('href="/checks/x?n=51"');
    expect(band).toContain('Start with 51, the worst');
    expect(markup).not.toContain('rg-line');
    expect(markup).toContain('class="phone rg-page"');
  });

  it('shows the model line once, from the stored figures, under the band', () => {
    expect(count(markup, 'gemini-3.5-flash')).toBe(1);
    expect(markup).toContain('<div class="quiet-line"><p class="quiet"><span>gemini-3.5-flash</span><span>96 s</span><span>₹3.97</span></p>');
    expect(markup.indexOf('class="capband')).toBeLessThan(markup.indexOf('class="quiet-line"'));
  });

  it('draws the picture tall, with a row for each finding that carries its number', () => {
    expect(markup).toContain('class="pic draw-frame pic--tall"');
    expect(markup).not.toContain('class="scalebar');
    expect(count(markup, 'data-n="')).toBe(5);
  });
});

describe('measured, in Hindi', () => {
  const markup = page(run(five()), { lang: 'hi' });

  it('says the count, the action and the place in Hindi', () => {
    expect(markup).toContain('75 में से 5 को इंसान देखे');
    expect(markup).toContain('51 से शुरू करें, सबसे गंभीर');
    const header = markup.slice(markup.indexOf('<header'), markup.indexOf('</header>'));
    expect(header).toContain('P1 सामने, बायाँ कोना');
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

  it('counts what needs a person, not what was not assessed', () => {
    expect(markup).toContain('<h1 class="answer">11 of 76 need a person</h1>');
    expect(markup).toContain('26 seen built.');
  });

  it('says how many were not assessed and why, with the way to check again', () => {
    const line = markup.slice(markup.indexOf('class="rg-line gut"'));
    const one = line.slice(0, line.indexOf('</div>'));
    expect(one).toContain('<p>39 not assessed.</p>');
    expect(one).toMatch(/class="ctl"[^>]*>Check again</);
    expect(one).not.toContain('did not answer');
  });

  it('groups the eleven by outcome', () => {
    const counts = [...markup.matchAll(/<h2 class="rg-group">[^<]*<span>(\d+)<\/span>/g)].map((m) => Number(m[1]));
    expect(counts.length).toBeGreaterThan(1);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(11);
    expect(count(markup, 'class="row"')).toBe(11);
  });

  it('keeps the not assessed in a list behind one line, each one tap from its page', () => {
    const na = markup.slice(markup.indexOf('<details class="more rg-na gut"'));
    expect(na).toContain('<summary>The 39, by element</summary>');
    expect(na).toContain('<p class="q">The model did not answer 3 of 5 calls.</p>');
    expect(na).toContain('<p class="q" lang="en">The model did not answer in time.</p>');
    expect(count(na.slice(0, na.indexOf('</details>')), '<a href')).toBe(39);
  });
});

describe('one decided', () => {
  it('offers the next one to decide', () => {
    const findings = five().map((f) => (f.n === 51 ? { ...f, decision: decision('confirmed') } : f));
    const markup = page(run(findings));
    expect(foot(markup)).toContain('Next: 2');
    expect(foot(markup)).toContain('href="/checks/x?n=2"');
  });

  it('offers all checks when every one is decided and the day report is not ready', () => {
    const findings = five().map((f) => (f.status === 'as_designed' ? f : { ...f, decision: decision('dismissed') }));
    const band = foot(page(run(findings)));
    expect(band).toContain('All checks');
    expect(band).toContain('href="/checks"');
  });

  it('offers the day report when every one is decided and it is ready', () => {
    const findings = five().map((f) => (f.status === 'as_designed' ? f : { ...f, decision: decision('dismissed') }));
    const band = foot(page(run(findings), { reportReady: true }));
    expect(band).toContain('Day report');
    expect(band).toContain(`href="${sendingLinks.report('shanti-a')}"`);
  });
});

describe('nothing to review', () => {
  const markup = page(run(passes(200, 75)));

  it('says 0 of 75 and that position and size were not checked', () => {
    expect(markup).toContain('<h1 class="answer">0 of 75 need a person</h1>');
    expect(markup).toContain('75 seen built.');
    expect(markup).toContain('Position and size not checked.');
    expect(markup).not.toMatch(/sign.off/);
  });

  it('shows no list and no ring, and offers another view', () => {
    expect(markup).not.toContain('list-head');
    expect(markup).not.toContain('class="row"');
    expect(markup).toContain('class="phone rg-page rg-page--none"');
    const band = foot(markup);
    expect(band).toContain('Check another view');
    expect(band).toContain('href="/a/shanti-a/P1"');
  });

  it('shows no tick and never the word match', () => {
    expect(markup).not.toMatch(/\bmatch/i);
    expect(markup).not.toContain('✓');
  });
});

describe('no model', () => {
  const markup = page(run([], { mode: 'standin', model: 'none', costInr: 0, durationMs: 0 } as Partial<CheckRun>));

  it('says no model is connected and that nothing looked', () => {
    expect(markup).toContain('<h1 class="answer">No AI model is connected.</h1>');
    expect(markup).toContain('<span>Nothing looked at this picture.</span>');
    expect(markup).toContain('class="phone rg-page rg-page--no-model"');
  });

  it('draws the design with its legend and nothing else', () => {
    expect(markup).toMatch(/<p class="rg-legend gut">[^]*class="swatch[^]*Drawing<\/p>/);
    expect(markup).not.toContain('class="row"');
    expect(markup).not.toContain('class="quiet');
    expect(markup).not.toContain('list-head');
  });

  it('offers to save the picture and speaks of no stand-in', () => {
    expect(foot(markup)).toMatch(/<button type="button" class="btn">Save picture<\/button>/);
    expect(markup.toLowerCase()).not.toContain('placeholder');
    expect(markup.toLowerCase()).not.toContain('stand-in');
    expect(markup.toLowerCase()).not.toContain('standin');
  });

  it('shows the way to connect only when it is given one', () => {
    expect(markup).not.toContain('How to connect a model');
    expect(page(run([], { mode: 'standin' } as Partial<CheckRun>), { connectTo: '/privacy' })).toMatch(/class="btn2"[^>]*>How to connect a model</);
  });
});

describe('one needs a person', () => {
  it('says needs, not need', () => {
    const markup = page(run([finding(51, 'missing'), ...passes(200, 74)]));
    expect(markup).toContain('<h1 class="answer">1 of 75 needs a person</h1>');
  });
});

describe('a notice', () => {
  it('is the last thing in the main part', () => {
    const markup = page(run(five()), { notice: h('p', { className: 'notice' }, 'Project could not be loaded.') });
    const main = markup.slice(markup.indexOf('<main'), markup.indexOf('</main>'));
    expect(main.endsWith('<p class="notice">Project could not be loaded.</p>')).toBe(true);
  });
});
