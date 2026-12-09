import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CheckRun, Mark } from '../../../../shared/api';
import { demoProject } from '../../../../shared/demo';
import type { Decision, Finding, FindingStatus } from '../../../../shared/findings';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { resultOf } from './model';
import { Wide } from './CheckResult';
import { OpenEvidence, OpenFinding } from './OpenFinding';

vi.mock('../draw/useRunImage', () => ({ useRunImage: () => ({ state: 'ready', url: 'blob:picture' }) }));

function finding(n: number, status: FindingStatus, over: Partial<Finding> = {}): Finding {
  const deviation = status === 'missing' || status === 'shifted' || status === 'different';
  return {
    n,
    elementId: 'COL-S2-B3',
    kind: 'column',
    label: 'Column B3 · second floor',
    status,
    confidence: status === 'not_assessed' ? 0 : 0.96,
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

const other = (): Finding => finding(68, 'different', { severity: 'medium', confidence: 0.8 });

function page(f: Finding, others: Finding[] = [], opts: { lang?: UiLanguage; issueReady?: boolean; recordTo?: string } = {}): string {
  const r = run([f, ...others]);
  const node = h(OpenFinding, {
    run: r,
    finding: f,
    project: demoProject(),
    view: resultOf(r),
    base: '/checks/x',
    onRun: () => undefined,
    ...(opts.issueReady ? { issueReady: true } : {}),
    ...(opts.recordTo ? { recordTo: opts.recordTo } : {}),
  });
  return renderToStaticMarkup(h(LanguageProvider, { initial: opts.lang ?? 'en', children: node }));
}

const block = (markup: string, from: string): string => markup.slice(markup.indexOf(from));
const count = (markup: string, needle: string): number => markup.split(needle).length - 1;

describe('the evidence', () => {
  const f = finding(19, 'missing');
  const evidence = (r: CheckRun, lang: UiLanguage = 'en'): string =>
    renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: h(OpenEvidence, { run: r, finding: f }) }));

  it('draws the site and the drawing side by side, with a caption that starts with the plate', () => {
    const markup = evidence(run([f]));
    expect(markup).toContain('class="pair"');
    expect(count(markup, 'class="ev"')).toBe(2);
    expect(markup).toContain('<span class="ev-tab">Site</span>');
    expect(markup).toMatch(/<p class="ev-cap gut"><span class="plate">19<\/span> <span>Ring: where the drawing puts it, within about 17 cm\.<\/span><\/p>/);
  });

  it('on a virtual check names the tabs and says the ring is exact', () => {
    const markup = evidence({ ...run([f]), source: 'virtual' } as CheckRun);
    expect(markup).toContain('<span class="ev-tab">Simulated site</span>');
    expect(markup).toContain('<span class="ev-tab">Drawing</span>');
    expect(markup).toMatch(/<p class="ev-cap gut"><span class="plate">19<\/span> <span>Ring: where the drawing puts it\.<\/span> <span>Exact in a simulated view\.<\/span><\/p>/);
  });

  it('leaves the caption out when there is none and draws nothing for a finding with no mark', () => {
    const r = run([f]);
    expect(evidence({ ...r, source: 'camera' } as unknown as CheckRun)).not.toContain('ev-cap');
    expect(evidence({ ...r, marks: [] })).toBe('');
  });
});

describe('the laptop frame', () => {
  const wide = (r: CheckRun, open?: Finding): string =>
    renderToStaticMarkup(
      h(LanguageProvider, {
        initial: 'en',
        children: h(Wide, { run: r, project: demoProject(), view: resultOf(r), base: '/checks/x', onRun: () => undefined, ...(open ? { open } : {}) }),
      }),
    );

  it('holds the evidence block when the open finding has a mark', () => {
    const f = finding(19, 'missing');
    const markup = wide(run([f]), f);
    expect(markup).toContain('<section class="wx-evid">');
    expect(block(markup, 'class="wx-evid"')).toContain('class="pair"');
  });

  it('holds none with no open finding, or when the open finding has no mark', () => {
    const f = finding(19, 'missing');
    expect(wide(run([f]))).not.toContain('wx-evid');
    expect(wide({ ...run([f]), marks: [] }, f)).not.toContain('wx-evid');
  });
});

describe('undecided', () => {
  const markup = page(finding(19, 'missing'), [other()], { recordTo: '/checks/x?n=19&record=1' });
  const find = markup.slice(markup.indexOf('<section'), markup.indexOf('</section>'));
  const act = block(markup, 'class="wx-act"');

  it('says no outcome, no key plan and no crops: the open row and the left pane say them', () => {
    expect(find).toMatch(/<section class="wx-find" aria-label="[^"]+" data-outcome="missing">/);
    expect(find).not.toContain('wx-top');
    expect(find).not.toContain('Not built');
    expect(find).not.toContain('Confidence');
    expect(find).not.toContain('Decided by');
    expect(find).not.toContain('keyplan');
    expect(find).not.toContain('draw-crop');
    expect(find).not.toContain('0.96');
  });

  it('puts the model first, then the rule table with severity, reason and standards by number, then the way to the record', () => {
    expect(find).toContain('gemini-3.5-flash saw:');
    expect(find).toContain('<q lang="en">no column inside the outline</q>');
    expect(find).toContain('From the rule table:');
    expect(find).toContain('High severity.');
    expect(find).toMatch(/<span class="said-why"><span>A column that is not there leaves the beams and slab above it without their support\.<\/span><\/span>/);
    expect(find).toContain('<span class="said-std">IS 456:2000</span>');
    expect(find).not.toContain('plain and reinforced concrete');
    expect(find.indexOf('saw:')).toBeLessThan(find.indexOf('From the rule table:'));
    expect(find.indexOf('From the rule table:')).toBeLessThan(find.indexOf('class="btn-text"'));
    expect(find).toContain('href="/checks/x?n=19&amp;record=1"');
    expect(find).toContain('Sources and record');
  });

  it('asks, with the outlined decision on paper before the ink one, and says what stays true', () => {
    expect(act).toContain('<p class="wx-ask">Confirm on site today, then tell the structural engineer or safety officer.</p>');
    const two = block(act, 'class="wx-two"');
    expect(two).toMatch(/<button type="button" class="btn2">False alarm<small>off the day report<\/small><\/button><button type="button" class="btn">Confirm<\/button>/);
    expect(two).toMatch(/<p class="q"><span>Either can be undone\.<\/span><\/p>/);
    expect(act).not.toContain('Nothing is sent until you send it.');
    expect(act).not.toContain('wx-decided');
  });
});

describe('decided', () => {
  it('says it with its time and offers Undo, and the way on instead of the decisions', () => {
    const markup = page(finding(19, 'missing', { decision: decision('confirmed') }), [other()]);
    expect(markup).toMatch(/<p class="wx-decided" data-decided="confirmed" tabindex="-1"><span>Confirmed 3:42 pm<\/span><button type="button" class="btn-text">Undo<\/button><\/p>/);
    const two = block(markup, 'class="wx-two"');
    expect(two).toContain('Next: 68');
    expect(two).toContain('href="/checks/x?n=68"');
    expect(two).not.toContain('Confirm');
    expect(markup).not.toContain('wx-ask');
  });

  it('says a false alarm with its time', () => {
    const markup = page(finding(19, 'missing', { decision: decision('dismissed') }), [other()]);
    expect(markup).toMatch(/data-decided="dismissed"[^>]*><span>False alarm, off the day report <span class="q">3:42 pm<\/span><\/span><button type="button" class="btn-text">Undo<\/button>/);
  });

  it('with the issue page ready, drafts the issue and keeps the next one beside it', () => {
    const markup = page(finding(19, 'missing', { decision: decision('confirmed') }), [other()], { issueReady: true });
    expect(markup).toMatch(/<a href="\/checks\/x\?n=68" class="btn2">Next: 68<\/a><a href="\/checks\/x\?n=19&amp;issue=1" class="btn">Draft the issue<\/a>/);
  });
});

describe('cannot judge', () => {
  const markup = page(finding(56, 'cannot_judge', { severity: 'high', confidence: 0.58, secondLook: 'disagreed' }));

  it('draws the dashed plate in the caption of the evidence', () => {
    const r = run([finding(56, 'cannot_judge', { severity: 'high', confidence: 0.58, secondLook: 'disagreed' })]);
    const ev = renderToStaticMarkup(h(LanguageProvider, { initial: 'en', children: h(OpenEvidence, { run: r, finding: r.findings[0]! }) }));
    expect(ev).toContain('<span class="plate plate--cannot">56</span>');
    expect(markup).not.toContain('wx-top');
  });

  it('offers to check again from here or to confirm on site', () => {
    expect(block(markup, 'class="wx-act"')).toContain('Check it on site, or photograph it from closer or another side and check again.');
    expect(markup).toMatch(/<a href="[^"]+" class="btn2">Check again from here<\/a><button type="button" class="btn">Confirm on site<\/button>/);
  });
});

describe('a pass', () => {
  it('offers nothing to decide', () => {
    const markup = page(finding(3, 'as_designed', { note: '', severity: 'none', why: '', reference: '' }));
    expect(markup).toContain('data-outcome="as_designed"');
    expect(markup).toContain('Position and size not checked from this photo.');
    expect(markup).not.toContain('Confidence');
    expect(markup).not.toContain('0.96');
    expect(markup).not.toContain('wx-two');
    expect(markup).not.toContain('Confirm');
    expect(markup).not.toContain('From the rule table');
  });
});

describe('in Hindi', () => {
  const hi = page(finding(19, 'missing'), [], { lang: 'hi' });

  it('draws no key plan and no crops', () => {
    expect(hi).not.toContain('keyplan');
    expect(hi).not.toContain('draw-crop');
  });

  it('says the decisions in Hindi', () => {
    for (const s of ['पुष्टि करें', 'ग़लत चेतावनी', 'रिपोर्ट से बाहर', 'दोनों बदले जा सकते हैं।']) expect(hi).toContain(s);
  });
});
