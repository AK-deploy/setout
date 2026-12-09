import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CheckRun, Mark } from '../../../../shared/api';
import type { Finding, FindingStatus } from '../../../../shared/findings';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { ChecksWide } from './ChecksWide';

const where = { origin: 'http://localhost', search: '' };
vi.stubGlobal('location', where);
vi.mock('../../lib/router', async (original) => ({
  ...(await original<typeof import('../../lib/router')>()),
  useQuery: () => new URLSearchParams(where.search),
}));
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
const noModel = (id: string, over: Partial<CheckRun> = {}): CheckRun => run(id, [], { mode: 'standin', source: 'virtual', ...over });

const set = (): CheckRun[] => [
  measured('c-old', { createdAt: '2026-12-07T06:02:00Z', source: 'live' }),
  measured('c-new', { createdAt: '2026-12-08T08:21:00Z' }),
  noModel('c-mid', { createdAt: '2026-12-07T10:40:00Z', durationMs: 0, costInr: 0 }),
];

function render(node: ReturnType<typeof h>, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}
const page = (runs: CheckRun[], opts: { lang?: UiLanguage; reportReady?: boolean; sel?: string } = {}) => {
  where.search = opts.sel ? `?sel=${opts.sel}` : '';
  return render(h(ChecksWide, { runs, ...(opts.reportReady ? { reportReady: true } : {}) }), opts.lang);
};
const cells = (row: string): string[] => [...row.matchAll(/<t[dh][^>]*>(.*?)<\/t[dh]>/g)].map((m) => m[1]!.replace(/<[^>]+>/g, ''));
const bodyRows = (markup: string): string[] => markup.slice(markup.indexOf('<tbody>')).split('<tr').slice(1);
const side = (markup: string): string => markup.slice(markup.indexOf('class="wide-side"'));

describe('the table', () => {
  const markup = page(set());

  it('has the eight column heads', () => {
    const head = markup.slice(markup.indexOf('<thead>'), markup.indexOf('</thead>'));
    expect(head.split('scope="col"').length - 1).toBe(8);
    expect(cells(head)).toEqual(['Sheet', 'Time', 'How made', 'Model', 'Need a person', 'Decided', 'Time taken', 'Cost']);
    expect(markup.split('<col ').length - 1).toBe(8);
    expect(head).not.toContain('style=');
  });

  it('has one row for each check, most recent first', () => {
    const rows = bodyRows(markup);
    expect(rows).toHaveLength(3);
    expect(rows.map((r) => r.match(/sel=([\w-]+)/)?.[1])).toEqual(['c-new', 'c-mid', 'c-old']);
  });

  it('reads the measured row from the check', () => {
    const row = cells(bodyRows(markup)[0]!);
    expect(row[0]).toBe('P1');
    expect(row[2]).toBe('Uploaded photo');
    expect(row.slice(3)).toEqual(['gemini-3.5-flash', '5 of 75', '2 of 5', '96 s', '₹3.97']);
  });

  it('keeps the table plain: no filters, no search box, no sorting', () => {
    expect(markup).not.toContain('<input');
    expect(markup).not.toContain('<select');
    expect(markup).not.toContain('Sample data');
  });
});

describe('no model', () => {
  const row = bodyRows(page(set()))[1]!;

  it('has one cell across the three columns and no count', () => {
    expect(row.match(/colspan="3"/gi)).toHaveLength(1);
    expect(row).toMatch(/<td colspan="3">No model: nothing was checked\.<\/td>/i);
    expect(row).not.toContain(' of ');
    expect(cells(row)).toHaveLength(6);
  });
});

describe('the picked check', () => {
  it('is the newest when nothing is picked, and the right pane gives its headline and the way in', () => {
    const markup = page(set());
    const rows = bodyRows(markup);
    expect(rows[0]).toContain('aria-selected="true"');
    expect(rows[1]).not.toContain('aria-selected');
    expect(rows[2]).not.toContain('aria-selected');
    const right = side(markup);
    expect(right).toContain('<h2 class="answer">5 of 75 need a person</h2>');
    expect(right).toContain('href="/checks/c-new"');
    expect(right).toContain('Open this check');
    expect(right).toContain('gemini-3.5-flash');
  });

  it('follows ?sel=, and says for a check with no model that nothing looked at the picture', () => {
    const markup = page(set(), { sel: 'c-mid' });
    const rows = bodyRows(markup);
    expect(rows[1]).toContain('aria-selected="true"');
    expect(rows[0]).not.toContain('aria-selected');
    const right = side(markup);
    expect(right).toContain('No AI model is connected.');
    expect(right).toContain('Nothing looked at this picture.');
    expect(right).toContain('href="/checks/c-mid"');
    expect(right).not.toContain('need a person');
  });

  it('keeps the space between two sentences of the rest outside the spans', () => {
    const rest = side(page(set())).match(/<p class="rest">(.*?)<\/p>/)![1]!;
    expect(rest.split('<span>').length - 1).toBeGreaterThanOrEqual(2);
    expect(rest).toContain('</span> <span>');
    expect(rest).not.toContain('<span> ');
  });

  it('puts the day report to the left of the way in, only when it is ready', () => {
    const on = side(page(set(), { reportReady: true }));
    expect(on.indexOf('Day report')).toBeGreaterThan(-1);
    expect(on.indexOf('Day report')).toBeLessThan(on.indexOf('Open this check'));
    expect(side(page(set()))).not.toContain('Day report');
  });
});

describe('in Hindi', () => {
  it('reads the column heads and the counts in Hindi', () => {
    const markup = page(set(), { lang: 'hi' });
    const head = markup.slice(markup.indexOf('<thead>'), markup.indexOf('</thead>'));
    expect(cells(head)).toEqual(['शीट', 'समय', 'कैसे हुई', 'मॉडल', 'इंसान देखे', 'तय हुए', 'लगा समय', 'ख़र्च']);
    expect(markup).toContain('75 में से 5');
    expect(markup).toContain('मॉडल नहीं: कुछ जाँचा नहीं गया।');
  });
});
