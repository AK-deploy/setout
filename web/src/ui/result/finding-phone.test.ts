import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CheckRun, Mark } from '../../../../shared/api';
import { demoProject } from '../../../../shared/demo';
import type { Decision, Finding, FindingStatus } from '../../../../shared/findings';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { FindingPhone } from './FindingPhone';
import { resultOf } from './model';

vi.mock('../draw/useRunImage', () => ({ useRunImage: () => ({ state: 'ready', url: 'blob:picture' }) }));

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
    note: 'no column inside the outline',
    severity: deviation ? 'high' : 'none',
    why: 'A column that is not there leaves the beams and slab above it without their support.',
    reference: 'IS 456:2000 (plain and reinforced concrete)',
    secondLook: 'agreed',
    ...over,
  };
}

const mark = (n: number): Mark => ({ n, elementId: 'COL-S2-B3', box: [0.55, 0.3, 0.58, 0.37], hull: [[0.55, 0.3], [0.58, 0.3], [0.58, 0.37], [0.55, 0.37]], area: 0.02, depth: 10 });

function run(findings: Finding[]): CheckRun {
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
  } as unknown as CheckRun;
}

/** Today at 15:42 local time, as the server would store it. */
const at = (): string => {
  const d = new Date();
  d.setHours(15, 42, 0, 0);
  return d.toISOString();
};
const decision = (verdict: Decision['verdict']): Decision => ({ verdict, at: at() });

const open = (): Finding => finding(68, 'different', { severity: 'medium' });

function page(f: Finding, others: Finding[] = [], opts: { lang?: UiLanguage; issueReady?: boolean } = {}): string {
  const r = run([f, ...others]);
  const node = h(FindingPhone, {
    run: r,
    finding: f,
    project: demoProject(),
    view: resultOf(r),
    base: '/checks/x',
    onRun: () => undefined,
    ...(opts.issueReady ? { issueReady: true } : {}),
  });
  return renderToStaticMarkup(h(LanguageProvider, { initial: opts.lang ?? 'en', children: node }));
}

const foot = (markup: string): string => (markup.includes('<footer') ? markup.slice(markup.indexOf('<footer'), markup.indexOf('</footer>')) : '');
const count = (markup: string, needle: string): number => markup.split(needle).length - 1;

describe('undecided', () => {
  const markup = page(finding(19, 'missing'));
  const band = foot(markup);

  it('asks, offers both decisions and says what stays true', () => {
    expect(band).toContain('class="foot foot--finding"');
    expect(band).toContain('<p class="foot-ask">Confirm on site today, then tell the structural engineer or safety officer.</p>');
    const two = band.slice(band.indexOf('class="foot-two"'));
    expect(two).toMatch(/<button type="button" class="btn btn--alt">False alarm<small>off the day report<\/small><\/button><button type="button" class="btn">Confirm<\/button>/);
    expect(band).toMatch(/<p class="foot-after"><span>Either can be undone\.<\/span><\/p>/);
    expect(band.indexOf('False alarm')).toBeLessThan(band.indexOf('>Confirm<'));
    expect(band).toContain('btn btn--alt');
  });

  it('has a one-row header with the sheet and the language, and the project name nowhere', () => {
    expect(markup).toMatch(/<header class="hdr-row"><p class="hdr-place">P1[^<]*<\/p>/);
    expect(markup).not.toContain('class="hdr"');
    expect(markup).not.toContain('Shanti');
  });

  it('does not say that nothing is sent', () => {
    expect(markup).not.toContain('Nothing is sent until you send it.');
  });

  it('has no decided line', () => {
    expect(markup).not.toContain('f-decided');
    expect(markup).toContain('class="phone f-page"');
  });
});

describe('confirmed at 15:42 today', () => {
  const f = finding(19, 'missing', { decision: decision('confirmed') });

  it('says it with the time and offers Undo, and never says who', () => {
    const markup = page(f, [open()]);
    expect(markup).toMatch(/<p class="f-decided gut" data-decided="confirmed" tabindex="-1"><span>Confirmed 3:42 pm<\/span><button type="button" class="btn-text">Undo<\/button><\/p>/);
    expect(markup).not.toContain('by you');
    expect(markup).not.toContain('आपने');
    const band = foot(markup);
    expect(band).not.toContain('>Confirm<');
    expect(band).toContain('href="/checks/x?n=68"');
    expect(band).toContain('Next: 68');
  });

  it('with the issue page ready, drafts the issue and keeps the next one beside it', () => {
    const band = foot(page(f, [open()], { issueReady: true }));
    expect(band).toMatch(/<a href="\/checks\/x\?n=68" class="btn btn--alt">Next: 68<\/a><a href="\/checks\/x\?n=19&amp;issue=1" class="btn">Draft the issue<\/a>/);
    expect(band).not.toContain('foot-after');
    expect(band).not.toContain('Nothing is sent until you send it.');
    expect(band).not.toContain('Either can be undone');
  });

  it('without the issue page, offers no draft', () => {
    expect(foot(page(f, [open()]))).not.toContain('Draft the issue');
  });
});

describe('dismissed', () => {
  const markup = page(finding(19, 'missing', { decision: decision('dismissed') }), [open()], { issueReady: true });

  it('says what it did, with its time, and offers Undo', () => {
    expect(markup).toMatch(/<p class="f-decided gut" data-decided="dismissed" tabindex="-1"><span>False alarm, off the day report <span class="q">3:42 pm<\/span><\/span><button type="button" class="btn-text">Undo<\/button><\/p>/);
  });

  it('offers the way on and no issue', () => {
    const band = foot(markup);
    expect(band).not.toContain('Draft the issue');
    expect(band).toContain('Next: 68');
    expect(band).not.toContain('foot-two');
  });
});

describe('cannot judge', () => {
  const band = foot(page(finding(56, 'cannot_judge', { severity: 'high', confidence: 0.58, secondLook: 'disagreed' })));

  it('asks to check it on site or from closer, and offers both ways', () => {
    expect(band).toContain('Check it on site, or photograph it from closer or another side and check again.');
    expect(band).toMatch(/<a href="[^"]+" class="btn btn--alt">Check again from here<\/a>/);
    expect(band).toMatch(/<button type="button" class="btn">Confirm on site<\/button>/);
  });
});

describe('not assessed and a pass', () => {
  it('offers only to check again for a finding that was not assessed', () => {
    const band = foot(page(finding(4, 'not_assessed')));
    expect(band).toContain('Check again');
    expect(band).not.toContain('Confirm');
    expect(band).not.toContain('False alarm');
  });

  it('has no foot band for a pass', () => {
    expect(foot(page(finding(3, 'as_designed')))).toBe('');
  });
});

describe('in Hindi', () => {
  it('says the decisions and the lines under them in Hindi', () => {
    const band = foot(page(finding(19, 'missing'), [], { lang: 'hi' }));
    for (const s of ['पुष्टि करें', 'ग़लत चेतावनी', 'रिपोर्ट से बाहर', 'दोनों बदले जा सकते हैं।']) expect(band).toContain(s);
    expect(band).not.toContain('आपके भेजने तक कुछ नहीं जाता।');
  });

  it('says the decided line and Undo in Hindi', () => {
    const markup = page(finding(19, 'missing', { decision: decision('confirmed') }), [], { lang: 'hi' });
    expect(markup).toContain('पुष्टि हुई, 3:42 pm');
    expect(markup).toContain('वापस लें');
  });
});
