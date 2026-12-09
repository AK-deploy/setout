import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CheckRun, Mark } from '../../../../shared/api';
import { demoProject } from '../../../../shared/demo';
import type { Decision, Finding, FindingStatus } from '../../../../shared/findings';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { resultOf } from './model';
import { OpenFinding } from './OpenFinding';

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
const keyplanWidth = (markup: string): string | undefined => markup.match(/<svg class="keyplan[^"]*" width="(\d+)"/)?.[1];

describe('undecided', () => {
  const markup = page(finding(19, 'missing'), [other()], { recordTo: '/checks/x?n=19&record=1' });
  const find = markup.slice(markup.indexOf('<section'), markup.indexOf('</section>'));
  const act = block(markup, 'class="wx-act"');

  it('shows the outcome and the confidence band on one line, with the way to the record, then what it rests on', () => {
    expect(find).toMatch(/<section class="wx-find" aria-label="[^"]+" data-outcome="missing">/);
    const top = find.slice(find.indexOf('<div class="wx-top"'), find.indexOf('</div>'));
    expect(top).toContain('Not built');
    expect(top).toContain('Confidence high: seen by eye, two looks agree.');
    expect(top).toContain('class="btn-text"');
    expect(top).not.toContain('plate');
    expect(find).toContain('Decided by:');
    expect(find).toContain('Two looks at a close-up of this element. Code does not measure position or size from a photo.');
    expect(find).not.toContain('0.96');
    expect(find).not.toContain('Confidence high, 0.96');
  });

  it('shows the key plan and the two crops side by side', () => {
    const ev = block(find, 'class="wx-ev"');
    expect(ev).toContain('<svg class="keyplan');
    expect(count(ev, 'class="draw-crop"')).toBe(2);
    expect(ev.indexOf('keyplan')).toBeLessThan(ev.indexOf('draw-crop'));
  });

  it('puts the model first, then the rule table with severity and standards and no reason', () => {
    expect(find).toContain('gemini-3.5-flash saw:');
    expect(find).toContain('<q lang="en">no column inside the outline</q>');
    expect(find).toContain('From the rule table:');
    expect(find).toContain('High severity.');
    expect(find).toContain('IS 456:2000');
    expect(find).not.toContain('leaves the beams and slab above it');
    expect(find.indexOf('saw:')).toBeLessThan(find.indexOf('From the rule table:'));
  });

  it('asks, with the outlined decision on paper before the ink one, and says what stays true', () => {
    expect(act).toContain('<p class="wx-ask">Confirm on site today, then tell the structural engineer or safety officer.</p>');
    const two = block(act, 'class="wx-two"');
    expect(two).toMatch(/<button type="button" class="btn2">False alarm<small>off the day report<\/small><\/button><button type="button" class="btn">Confirm<\/button>/);
    expect(two).toMatch(/<p class="q"><span>Either can be undone\.<\/span><span> Nothing is sent until you send it\.<\/span><\/p>/);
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
    expect(markup).toMatch(/data-decided="dismissed"[^>]*><span>False alarm, off the day report<span class="q">3:42 pm<\/span><\/span><button type="button" class="btn-text">Undo<\/button>/);
  });

  it('with the issue page ready, drafts the issue and keeps the next one beside it', () => {
    const markup = page(finding(19, 'missing', { decision: decision('confirmed') }), [other()], { issueReady: true });
    expect(markup).toMatch(/<a href="\/checks\/x\?n=68" class="btn2">Next: 68<\/a><a href="\/checks\/x\?n=19&amp;issue=1" class="btn">Draft the issue<\/a>/);
  });
});

describe('cannot judge', () => {
  const markup = page(finding(56, 'cannot_judge', { severity: 'high', confidence: 0.58, secondLook: 'disagreed' }));

  it('draws the dashed plate in the top line', () => {
    const top = markup.slice(markup.indexOf('<div class="wx-top"'), markup.indexOf('</div>'));
    expect(top).toContain('plate');
    expect(top).toContain('56');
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
    expect(markup).toContain('<p class="outcome">Seen built</p>');
    expect(markup).toContain('Position and size not checked from this photo.');
    expect(markup).toContain('Decided by:');
    expect(markup).not.toContain('Confidence');
    expect(markup).not.toContain('0.96');
    expect(markup).not.toContain('wx-two');
    expect(markup).not.toContain('Confirm');
    expect(markup).not.toContain('From the rule table');
  });
});

describe('in Hindi', () => {
  const en = page(finding(19, 'missing'));
  const hi = page(finding(19, 'missing'), [], { lang: 'hi' });

  it('asks the key plan at 96 with no viewpoint and the crops at 84', () => {
    expect(keyplanWidth(hi)).toBeDefined();
    expect(keyplanWidth(hi)).not.toBe(keyplanWidth(en));
    expect(hi).not.toContain('kp-arrow');
    expect(en).toContain('kp-arrow');
    expect(count(hi, 'width:84px;height:84px')).toBe(2);
    expect(count(en, 'width:108px;height:108px')).toBe(2);
  });

  it('says the decisions in Hindi', () => {
    for (const s of ['पुष्टि करें', 'ग़लत चेतावनी', 'रिपोर्ट से बाहर', 'दोनों बदले जा सकते हैं।']) expect(hi).toContain(s);
  });
});
