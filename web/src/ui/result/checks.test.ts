// @vitest-environment jsdom
import { createElement as h } from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CheckRun, Mark } from '../../../../shared/api';
import type { Finding, FindingStatus } from '../../../../shared/findings';
import { ApiFailure, api } from '../../lib/api';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { CheckPage } from '../Checks';
import { sendingLinks } from '../sending/links';
import { AgentAccess } from './AgentAccess';
import { ChecksPhone } from './ChecksPhone';
import { listFacts } from './projects';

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
const page = (runs: CheckRun[], opts: { lang?: UiLanguage; reportReady?: boolean } = {}) =>
  render(h(ChecksPhone, { runs, ...(opts.reportReady ? { reportReady: true } : {}) }), opts.lang);

describe('facts', () => {
  it('puts the most recent check first', () => {
    expect(listFacts(set()).ordered.map((r) => r.id)).toEqual(['c-new', 'c-mid', 'c-old']);
  });

  it('counts what is left to decide with the result view, and a check with no model adds nothing', () => {
    expect(listFacts([measured('a')]).left).toBe(3);
    expect(listFacts([measured('a'), clear('b')]).left).toBe(3);
    expect(listFacts([measured('a'), noModel('b')]).left).toBe(3);
  });

  it('lists each project once, in that order', () => {
    const two = [measured('a'), measured('b', { projectId: 'other', projectName: 'Other Block', createdAt: '2026-12-09T08:00:00Z' }), clear('c')];
    expect(listFacts(two).projects).toEqual([
      { id: 'other', name: 'Other Block' },
      { id: 'shanti-a', name: 'Shanti Residency Block A' },
    ]);
  });
});

describe('rows', () => {
  const markup = page(set());

  it('says how many checks and how many findings are left', () => {
    expect(markup).toContain('<h1 class="cl-sum">3 checks on this phone. 3 findings still to decide.</h1>');
  });

  it('has one link row per check, to its page', () => {
    expect(markup.split('class="cl-row"').length - 1).toBe(3);
    for (const id of ['c-new', 'c-mid', 'c-old']) expect(markup).toContain(`href="/checks/${id}" class="cl-row"`);
  });

  it('names the sheet, when, how, and what is left', () => {
    expect(markup).toContain('P1 front, left corner');
    expect(markup).toContain('photo');
    expect(markup).toContain('5 need a person, 2 decided');
    expect(markup).toContain('live');
    expect(markup).toContain('virtual site');
  });

  it('says a check with no model checked nothing, and gives it no count and no rings', () => {
    const rows = markup.split('<li>').slice(1);
    const row = rows.find((r) => r.includes('/checks/c-mid'))!;
    expect(row).toContain('No model: nothing was checked.');
    expect(row).not.toContain('need a person');
    expect(row).not.toContain('<polygon');
  });

  it('shows no tally, glyph, chevron or row number', () => {
    expect(markup).not.toContain('chevron');
    expect(markup).not.toContain('class="glyph"');
    expect(markup).not.toContain('ledger');
  });

  it('puts the one project in the header and not in the rows', () => {
    const header = markup.slice(markup.indexOf('<header'), markup.indexOf('</header>'));
    expect(header).toContain('Shanti Residency Block A');
    expect(markup.slice(markup.indexOf('</header>'))).not.toContain('Shanti Residency Block A');
  });

  it('names the project in each row when there are two', () => {
    const two = page([measured('a'), measured('b', { projectId: 'other', projectName: 'Other Block', createdAt: '2026-12-09T08:00:00Z' })]);
    const body = two.slice(two.indexOf('</header>'));
    expect(body).toContain('Other Block');
    expect(body).toContain('Shanti Residency Block A');
    const header = two.slice(two.indexOf('<header'), two.indexOf('</header>'));
    expect(header).not.toContain('Other Block');
  });
});

describe('no report page yet', () => {
  it('has no foot band without reportReady', () => {
    expect(page(set())).not.toContain('<footer class="foot');
  });

  it('offers the day report when it is ready', () => {
    const markup = page(set(), { reportReady: true });
    const band = markup.slice(markup.indexOf('<footer'), markup.indexOf('</footer>'));
    expect(band).toContain('Day report');
    expect(band).toContain(`href="${sendingLinks.report('shanti-a')}"`);
    expect(band).toContain('class="btn"');
  });
});

describe('agent access', () => {
  it('is a closed details with its one line, and the session id is not in the page', () => {
    const markup = render(h(AgentAccess));
    expect(markup).toMatch(/<details class="more cl-agent gut"><summary>Let an agent read these checks<\/summary>/);
    expect(markup).not.toContain(' open');
    expect(markup).toContain('Anyone who has the id can read these checks, so share it only with an agent you run.');
    expect(markup).toContain('http://localhost/mcp');
    expect(markup).toContain('Show this browser’s session id');
    expect(markup).not.toContain('Session id');
  });
});

describe('in Hindi', () => {
  const markup = page(set(), { lang: 'hi' });
  it('says the sums in Hindi', () => {
    expect(markup).toContain('इस फ़ोन पर 3 जाँच। 3 पर फ़ैसला बाकी।');
    expect(markup).toContain('5 को इंसान देखे, 2 पर फ़ैसला हुआ');
    expect(markup).toContain('मॉडल नहीं: कुछ जाँचा नहीं गया।');
  });
});

describe('a check that cannot be loaded', () => {
  async function load(failure: ApiFailure): Promise<string> {
    vi.spyOn(api, 'run').mockRejectedValue(failure);
    const host = document.createElement('div');
    const root = createRoot(host);
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    await act(async () => {
      root.render(h(LanguageProvider, { initial: 'en', children: h(CheckPage, { id: 'gone' }) }));
    });
    const markup = host.innerHTML;
    await act(async () => root.unmount());
    return markup;
  }

  it('is not found for a 404: the way to the start, where checks are kept, no retry and no server sentence', async () => {
    const markup = await load(new ApiFailure('No such check.', 404, 'not_found'));
    expect(markup).toContain('Page not found');
    expect(markup).toContain('Go to the start');
    expect(markup).toContain('Checks are visible only in the browser that made them.');
    expect(markup).not.toContain('Try again');
    expect(markup).not.toContain('No such check.');
  });

  it('keeps the server’s sentence and the retry for a 500', async () => {
    const markup = await load(new ApiFailure('The server failed.', 500, 'error'));
    expect(markup).toContain('The server failed.');
    expect(markup).toContain('Try again');
    expect(markup).not.toContain('Page not found');
  });
});
