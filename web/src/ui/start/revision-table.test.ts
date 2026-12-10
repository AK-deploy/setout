import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CheckRun, Mark } from '../../../../shared/api';
import type { Finding, FindingStatus } from '../../../../shared/findings';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { ChecksSheet, whenParts } from './RevisionTable';

vi.stubGlobal('location', { origin: 'http://localhost' });
vi.mock('../draw/useRunImage', () => ({ useRunImage: () => ({ state: 'ready', url: 'blob:picture' }) }));

let counter = 0;
function finding(n: number, status: FindingStatus, over: Partial<Finding> = {}): Finding {
  counter += 1;
  const deviation = status === 'missing' || status === 'shifted' || status === 'different';
  return {
    n,
    elementId: `E${counter}`,
    kind: 'column',
    label: `Column B${n} · second floor`,
    status,
    confidence: 0.95,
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

function run(id: string, findings: Finding[], over: Partial<CheckRun> = {}): CheckRun {
  return {
    id,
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
    hashes: { photo: 'a'.repeat(64), design: 'f'.repeat(64) },
    images: { photo: `/api/checks/${id}/image/photo`, design: `/api/checks/${id}/image/design` },
    ...over,
  } as unknown as CheckRun;
}

const passes = (from: number, count: number): Finding[] => Array.from({ length: count }, (_, i) => finding(from + i, 'as_designed'));
const decided = { verdict: 'confirmed', at: '2026-12-08T09:00:00Z' } as const;

/** Five need a person, two of them decided. */
const measured = (id: string, over: Partial<CheckRun> = {}): CheckRun =>
  run(
    id,
    [
      finding(2, 'shifted', { decision: decided }),
      finding(19, 'missing', { decision: decided }),
      finding(51, 'missing'),
      finding(56, 'cannot_judge', { secondLook: 'disagreed' }),
      finding(68, 'different'),
      ...passes(200, 70),
    ],
    over,
  );
/** Nothing left to decide. */
const clear = (id: string, over: Partial<CheckRun> = {}): CheckRun => run(id, passes(200, 20), over);
const noModel = (id: string, over: Partial<CheckRun> = {}): CheckRun => run(id, [], { mode: 'standin', source: 'virtual', ...over });


const set = (): CheckRun[] => [
  clear('c-old', { createdAt: '2026-12-07T06:02:00Z', source: 'live' }),
  measured('c-new', { createdAt: '2026-12-08T08:21:00Z' }),
  noModel('c-mid', { createdAt: '2026-12-07T10:40:00Z' }),
];

function render(node: ReturnType<typeof h>, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}
const page = (runs: CheckRun[], lang: UiLanguage = 'en') => render(h(ChecksSheet, { runs }), lang);
const rowOf = (markup: string, id: string): string => markup.split('<tr>').find((r) => r.includes(`/checks/${id}"`)) ?? '';

describe('a revision table on the schedule', () => {
  const markup = page(set());

  it('is one sheet with a hidden heading and the named table on the paper', () => {
    expect(markup).toContain('<div class="page mx checks');
    expect(markup).toContain('<h1 class="sr">Checks</h1>');
    expect(markup).toContain('<div class="paper"><table class="rev" aria-label="Checks">');
  });

  it('has four head cells: the triangle with its hidden word, then When, View, Result', () => {
    const thead = markup.slice(markup.indexOf('<thead>'), markup.indexOf('</thead>'));
    expect(thead.split('<th scope="col">').length - 1).toBe(4);
    expect(thead).toMatch(/<th scope="col"><svg class="revt"[^>]*><path[^>]*><\/path><\/svg><span class="sr">Number<\/span><\/th>/);
    expect(thead).not.toContain('<text');
    for (const word of ['When', 'View', 'Result']) expect(thead).toContain(`<th scope="col">${word}</th>`);
  });

  it('has three real rows before the 14 empty ones', () => {
    const body = markup.slice(markup.indexOf('<tbody>'), markup.indexOf('</tbody>'));
    expect(body.split('<tr>').length - 1).toBe(3);
    expect(body.split('<tr class="gz"').length - 1).toBe(14);
    expect(body.indexOf('<tr class="gz"')).toBeGreaterThan(body.lastIndexOf('<tr>'));
  });
});

describe('most recent first, numbered as revisions', () => {
  const markup = page(set());
  it('numbers the newest 3 and the first made 1', () => {
    const body = markup.slice(markup.indexOf('<tbody>'));
    const numbers = [...body.matchAll(/<text x="16" y="19">(\d)<\/text>/g)].map((m) => m[1]);
    expect(numbers).toEqual(['3', '2', '1']);
    expect(rowOf(markup, 'c-new')).toContain('<text x="16" y="19">3</text>');
    expect(rowOf(markup, 'c-old')).toContain('<text x="16" y="19">1</text>');
  });

  it('opens each check from its row', () => {
    for (const id of ['c-new', 'c-mid', 'c-old']) expect(markup).toContain(`<a href="/checks/${id}" class="rev-go">`);
    expect(markup.split('class="rev-go"').length - 1).toBe(3);
  });
});

describe('a row: its picture, when, the view, the result', () => {
  const markup = page(set());
  const row = rowOf(markup, 'c-new');

  it('draws the check, its photograph and five rings, casings before lines', () => {
    expect(row).toContain('<svg class="rev-pic keep"');
    expect(row).toMatch(/<svg class="rev-pic keep"[^>]*aria-hidden="true"/);
    expect(row.split('<image href="blob:picture"').length - 1).toBe(1);
    const ring = row.slice(row.indexOf('<g class="ring">'), row.indexOf('</g>'));
    expect(ring.split('class="case"').length - 1).toBe(5);
    expect(ring.split('class="lite"').length - 1).toBe(5);
    expect(ring.lastIndexOf('class="case"')).toBeLessThan(ring.indexOf('class="lite"'));
  });

  it('letters the day and the time, names the view, and plates the count', () => {
    expect((row.match(/<span class="fig">/g) ?? []).length).toBe(2);
    expect(row).toContain('<span class="tag">P1</span>');
    expect(row).toContain('<span class="plate plate--nb">5</span><span class="fig rev-of">/ 75</span>');
  });

  it('says the day as Today on the same day, else the date, in both languages', () => {
    const now = new Date('2026-12-09T00:00:00Z');
    expect(whenParts('2026-12-08T08:21:00Z', 'en', now).day).toBe('8 Dec');
    expect(whenParts('2026-12-08T08:21:00Z', 'hi', now).day).toBe('8 दिसंबर');
    expect(whenParts('2026-12-09T00:00:00Z', 'en', now).day).toBe('Today');
    expect(whenParts('2026-12-09T00:00:00Z', 'hi', now).day).toBe('आज');
    expect(whenParts('2026-12-08T08:21:00Z', 'en', now).time).toMatch(/^\d{2}:\d{2}$/);
    expect(whenParts('2026-12-08T08:21:00Z', 'hi', now).time).toBe(whenParts('2026-12-08T08:21:00Z', 'en', now).time);
  });
});

describe('nothing about how it was made', () => {
  const markup = page(set());
  it('shows no model, seconds, cost, source or sentence', () => {
    for (const word of ['gemini', '96 s', '96000', '₹', 'decided', 'photo', 'live']) expect(markup.toLowerCase()).not.toContain(word.toLowerCase());
    const texts = [...markup.matchAll(/>([^<]+)</g)].map((m) => m[1]);
    for (const text of texts) expect(text).not.toContain('.');
  });
});

describe('a check with nothing to look at', () => {
  it('has an ink plate', () => {
    expect(rowOf(page([clear('c')]), 'c')).toContain('class="plate plate--ok">0</span>');
  });
});

describe('a check with no model', () => {
  const row = rowOf(page(set()), 'c-mid');
  it('has no count and no ring', () => {
    expect(row).toContain('<span class="tag tag-none" role="img" aria-label="No model: nothing was checked.">');
    expect(row).toContain('pg pg-cross');
    expect(row).not.toContain('plate');
    expect(row).not.toContain('/ ');
    expect(row).not.toContain('<polygon');
  });
});

describe('the title block', () => {
  const markup = page(set());
  const foot = markup.slice(markup.indexOf('<footer'), markup.indexOf('</footer>'));

  it('names the sheet and its one project, counts the checks and offers the day report', () => {
    expect(foot).toContain('<p class="t1">Checks</p><p class="t2">Shanti Residency Block A</p>');
    expect(foot).toContain('<span class="m" role="img" aria-label="3 checks">3</span>');
    expect(foot.split('class="key key--ink"').length - 1).toBe(1);
    expect(foot).toMatch(/href="\/checks\?report=shanti-a&amp;day=2026-12-0[78]"/);
    expect(foot).toContain('pg pg-record');
    expect(foot).toContain('<span>Day report</span>');
    expect(markup).not.toContain('class="t-min"');
  });

  it('with two projects names none in the title block and each in its row', () => {
    const two = page([measured('a'), measured('b', { projectId: 'other', projectName: 'Other Block', createdAt: '2026-12-09T08:00:00Z' })]);
    const f = two.slice(two.indexOf('<footer'), two.indexOf('</footer>'));
    expect(f).not.toContain('class="t2"');
    expect(rowOf(two, 'a')).toContain('<span class="t-min">Shanti Residency Block A</span>');
    expect(rowOf(two, 'b')).toContain('<span class="t-min">Other Block</span>');
  });

  it('names one check as 1 check', () => {
    expect(page([clear('c')])).toContain('aria-label="1 check"');
  });
});

describe('in Hindi', () => {
  const markup = page(set(), 'hi');
  it('says the heading, the heads, the key and the mark in Hindi', () => {
    expect(markup).toContain('<h1 class="sr">पिछली जाँचें</h1>');
    expect(markup).toContain('<p class="t1">पिछली जाँचें</p>');
    for (const word of ['क्रम', 'कब', 'व्यू', 'नतीजा']) expect(markup).toContain(word);
    expect(markup).toContain('<span>दिन की रिपोर्ट</span>');
    expect(markup).toContain('aria-label="3 जाँच"');
  });
});

describe('no check yet', () => {
  const markup = page([]);
  it('is the empty ruling, the mark 0 and the one key to the virtual site', () => {
    const body = markup.slice(markup.indexOf('<tbody>'), markup.indexOf('</tbody>'));
    expect(body.split('<tr>').length - 1).toBe(0);
    expect(body.split('<tr class="gz"').length - 1).toBe(14);
    expect(markup).toContain('<span class="m" role="img" aria-label="0 checks">0</span>');
    const foot = markup.slice(markup.indexOf('<footer'), markup.indexOf('</footer>'));
    expect(foot.split('class="key key--ink"').length - 1).toBe(1);
    expect(foot).toContain('href="/site"');
    expect(foot).toContain('pg pg-station');
    expect(foot).toContain('<span>Virtual site</span>');
    expect(markup).not.toContain('No checks yet');
    expect(markup).not.toContain('Make the first one');
  });
});
