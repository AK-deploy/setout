import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CheckRun } from '../../../../shared/api';
import type { Finding } from '../../../../shared/findings';
import { demoProject } from '../../../../shared/demo';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';

vi.mock('../draw/useRunImage', () => ({ useRunImage: () => ({ state: 'ready', url: 'blob:photo' }) }));

const { CheckRecord } = await import('./CheckRecord');
const { decisionWords, hashMid, placementLine, shortId, whenWords } = await import('./record');
const { readFileSync } = await import('node:fs');

const project = demoProject();

function finding(n: number, over: Partial<Finding>): Finding {
  return {
    n,
    elementId: `E${n}`,
    kind: 'column',
    label: `Column B${n} · first floor`,
    status: 'missing',
    confidence: 0.9,
    note: 'The model’s words.',
    severity: 'high',
    why: '',
    reference: '',
    secondLook: 'agreed',
    ...over,
  };
}

/** Six findings: three need a person (a deviation, one that cannot be judged, a low pass), two show no difference, one was not assessed. */
const FINDINGS: Finding[] = [
  finding(1, { status: 'missing', confidence: 0.96, decision: { verdict: 'confirmed', at: '2026-12-08T08:35:00.000Z' } }),
  finding(2, { status: 'cannot_judge', confidence: 0.58, severity: 'medium', decision: { verdict: 'dismissed', at: '2026-12-08T08:40:00.000Z' } }),
  finding(3, { status: 'as_designed', confidence: 0.55, severity: 'low' }),
  finding(4, { status: 'as_designed', confidence: 0.93, severity: 'low' }),
  finding(5, { status: 'as_designed', confidence: 0.9, severity: 'low' }),
  finding(6, { status: 'not_assessed', confidence: 0, severity: 'low' }),
];

const HASH_A = 'a'.repeat(30) + 'b'.repeat(34);
const HASH_B = 'c'.repeat(30) + 'd'.repeat(34);

function run(over: Partial<CheckRun> = {}): CheckRun {
  return {
    id: 'k3f9a2c71d0e4b86a5c1',
    createdAt: '2026-12-08T08:21:44.000Z',
    projectId: project.id,
    projectName: project.name,
    anchorId: 'P1',
    source: 'virtual',
    mode: 'live',
    model: 'claude-test',
    appVersion: '1',
    durationMs: 41_000,
    usage: { calls: 9, inputTokens: 1000, outputTokens: 100 },
    costUsd: 0.1,
    costInr: 8.4,
    width: 1200,
    height: 900,
    marks: FINDINGS.map((f) => ({ n: f.n, elementId: f.elementId, box: [0.1, 0.2, 0.2, 0.5], hull: [[0.1, 0.2], [0.2, 0.2], [0.2, 0.5], [0.1, 0.5]], area: 0.03 })),
    findings: FINDINGS,
    warnings: [],
    hashes: { photo: HASH_A, design: HASH_B },
    images: { photo: '/api/checks/k3/image/photo', design: '/api/checks/k3/image/design' },
    ...over,
  } as unknown as CheckRun;
}

function render(r: CheckRun, lang: UiLanguage = 'en', scorecard?: { planted: number; caught: number; missed: number; falseAlarms: number }): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: h(CheckRecord, { run: r, project, ...(scorecard ? { scorecard } : {}) }) }));
}

describe('facts', () => {
  it('names a check by eight characters and shortens a hash in the middle', () => {
    expect(shortId('k3f9a2c71d0e4b86a5c1')).toBe('k3f9a2c7');
    const mid = hashMid('0123456789abcdef'.repeat(4));
    expect(mid).toHaveLength(25);
    expect(mid.slice(0, 12)).toBe('0123456789ab');
    expect(mid[12]).toBe('…');
    expect(mid.slice(13)).toBe('456789abcdef');
    expect(hashMid('abcdef')).toBe('abcdef');
    expect(hashMid('x'.repeat(24))).toBe('x'.repeat(24));
  });

  it('says when, in both languages with Latin digits', () => {
    expect(whenWords('2026-12-08T08:21:44.000Z', 'Asia/Kolkata')).toEqual(['8 Dec 2026, 13:51', '8 दिसंबर 2026, 13:51']);
  });
});

describe('what a person decided', () => {
  it('says no decision, a confirmation and a false alarm with the time', () => {
    expect(decisionWords(finding(1, {}), 'Asia/Kolkata')).toEqual(['Not decided', 'फ़ैसला बाकी']);
    const confirmed = finding(1, { decision: { verdict: 'confirmed', at: '2026-12-08T08:35:00.000Z' } });
    expect(decisionWords(confirmed, 'Asia/Kolkata')).toEqual(['Confirmed, 14:05', 'पुष्टि की, 14:05']);
    const dismissed = finding(1, { decision: { verdict: 'dismissed', at: '2026-12-08T08:35:00.000Z' } });
    expect(decisionWords(dismissed, 'Asia/Kolkata')[0]).toMatch(/^False alarm, /);
    expect(decisionWords(dismissed, 'Asia/Kolkata')[1]).toMatch(/^ग़लत चेतावनी, /);
    for (const f of [finding(1, {}), confirmed, dismissed]) for (const side of decisionWords(f, 'Asia/Kolkata')) expect(side).not.toContain('by you');
  });
});

describe('the record', () => {
  const markup = render(run());

  it('is one A4 section with the title, the count and the table of what needs a person', () => {
    expect(markup).toContain('<section class="a4 ck" data-sheet="record">');
    expect(markup).toContain('Record of one check');
    expect(markup).toContain('3 of 6 need a person');
    expect(markup).toContain('2 seen built. Position and size not checked.');
    expect(markup).not.toMatch(/sign.off/);
    expect(markup).not.toContain('show no difference');
    expect(markup).toContain('1 not assessed');
    const body = markup.slice(markup.indexOf('<tbody>'), markup.indexOf('</tbody>'));
    const rows = body.match(/<tr>/g) ?? [];
    expect(rows).toHaveLength(3);
    expect(body.match(/class="plate/g)).toHaveLength(3);
    expect(markup).toContain('class="ck-tbl"');
    expect(markup).toContain('class="ck-answer"');
    expect(markup).toContain('class="ck-rest"');
    expect(body.indexOf('B1')).toBeLessThan(body.indexOf('B2'));
    expect(body.indexOf('B2')).toBeLessThan(body.indexOf('B3'));
    for (const head of ['No.', 'Element and where', 'Outcome', 'Second look', 'A person decided']) expect(markup).toContain(`<th>${head}</th>`);
  });

  it('has a second-look column, the word agree in each cell, and no confidence number', () => {
    const body = markup.slice(markup.indexOf('<tbody>'), markup.indexOf('</tbody>'));
    expect(body.match(/<td>agree<\/td>/g)).toHaveLength(3);
    expect(markup).not.toContain('Confidence');
    expect(markup).not.toContain('0.9');
    expect(markup).not.toContain('0.5');
  });

  it('leaves the cell empty for any second look but agreed and disagreed, and says disagree', () => {
    const body = (list: Finding[]) => {
      const m = render(run({ findings: list }));
      return m.slice(m.indexOf('<tbody>'), m.indexOf('</tbody>'));
    };
    expect(body([finding(1, { secondLook: 'disagreed' })])).toContain('<td>disagree</td>');
    expect(body([finding(1, { secondLook: 'none' })])).not.toMatch(/<td>(agree|disagree)<\/td>/);
  });

  it('says no band of limits under the picture of a virtual check', () => {
    expect(markup).not.toContain('Checks whether each element is there, not where or how big.');
    expect(markup).not.toContain('Visual check, not a survey.');
    expect(markup).not.toContain('Simulated site');
    expect(markup).not.toContain('class="capband"');
  });

  it('says when it was made and what was decided, from the check alone', () => {
    expect(markup).toContain('Sheet');
    expect(markup).toContain('P1, front, left corner');
    expect(markup).toContain('On the virtual site, one picture');
    expect(markup).toContain('k3f9a2c7');
    expect(markup).toContain('Not decided');
    expect(markup).toContain('Confirmed, ');
    expect(markup).toContain('False alarm, ');
  });

  it('carries the model, the time, the cost and two shortened hashes, and ends there: no closing sentence', () => {
    expect(markup).toContain('claude-test');
    expect(markup).toContain('41 s');
    expect(markup).toContain('₹8.40');
    expect(markup).toContain(hashMid(HASH_A));
    expect(markup).toContain(hashMid(HASH_B));
    expect(markup).not.toContain(HASH_A);
    expect(markup).not.toMatch(/not an approval|A person confirms each finding/);
    expect(markup).not.toContain('ck-person');
  });

  it("the run's figures are a ruled list", () => {
    expect(markup).toContain('<dl class="ck-run">');
    expect(markup).toContain('<dt>Model</dt><dd>claude-test</dd>');
    expect(markup).toContain('<dt>Time</dt><dd>41 s</dd>');
    expect(markup).toContain('<dt>Model calls</dt><dd>9</dd>');
    expect(markup).toContain('<dt>Cost</dt><dd>₹8.40</dd>');
    expect(markup).not.toContain('class="quiet"');
    const hi = render(run(), 'hi');
    for (const label of ['मॉडल', 'समय', 'मॉडल कॉल', 'ख़र्च']) expect(hi).toContain(`<dt>${label}</dt>`);
    expect(render(run({ mode: 'standin', findings: [], marks: [] }))).not.toContain('ck-run');
  });

  it('plates name their kind', () => {
    expect(markup).toContain('class="plate plate--cj"');
    expect(markup.match(/class="plate plate--nb"/g)).toHaveLength(2);
    expect(markup).not.toContain('class="plate"');
    expect(markup).not.toContain('plate--cannot');
  });

  it('has no caption band, and its source names none of the retired parts', () => {
    expect(markup).not.toContain('class="capband"');
    const source = readFileSync(new URL('./CheckRecord.tsx', import.meta.url), 'utf8');
    for (const name of ['PictureCaption', 'limitLines', 'scaleOfRun', 'QuietLine']) expect(source).not.toContain(name);
  });

  it('its sheet is its own', () => {
    const print = readFileSync(new URL('./print.css', import.meta.url), 'utf8');
    const own = readFileSync(new URL('./record-print.css', import.meta.url), 'utf8');
    expect(print).not.toContain('.ck');
    expect(own).toContain('@page record');
    expect(own).toContain('.a4.ck');
    for (const old of ['var(--ink2)', 'var(--fs-', 'var(--face)']) expect(own).not.toContain(old);
  });

  it('holds no scale bar and no button on the picture', () => {
    expect(markup).not.toContain('scalebar');
    expect(markup).not.toContain('pic-toggle');
    expect(markup).not.toContain('data-avoid');
  });

  it('has no placing line for a virtual check, as the screen has none', () => {
    const view = { focalPx: 1800, atM: 6, eye: [4, -3], towards: [0, 1], photoErrorCm: 17, outlineErrorCm: 17, codeDistanceM: 1.6 };
    const withView = render(run({ view } as unknown as Partial<CheckRun>));
    expect(withView).not.toContain('Placement');
    expect(withView).not.toContain('Outlines within');
    expect(withView).not.toContain('class="capband"');
    expect(withView).not.toContain('scalebar');
    expect(placementLine(run({ view } as unknown as Partial<CheckRun>))).toBeUndefined();
  });

  it('the placement is one row of the facts', () => {
    const view = { focalPx: 1800, atM: 19, eye: [4, -3], towards: [0, 1], photoErrorCm: 17, outlineErrorCm: 17 };
    const upload = run({ source: 'upload', view } as unknown as Partial<CheckRun>);
    expect(render(upload)).toContain('<dt>Placement</dt><dd>Outlines within about 17 cm at 19 m.</dd>');
    expect(render(upload, 'hi')).toContain('<dt>जगह का अनुमान</dt>');
    const live = run({ source: 'live', view: { ...view, codeDistanceM: 1.6 } } as unknown as Partial<CheckRun>);
    expect(placementLine(live)).toEqual(['Code 1.6 m away.', 'कोड 1.6 m दूर।']);
    expect(render(live)).toContain('<dt>Placement</dt><dd>Code 1.6 m away.</dd>');
    expect(placementLine(run({ view: undefined }))).toBeUndefined();
    expect(render(run({ source: 'upload', view: undefined }))).not.toContain('Placement');
  });

  it('shows no scorecard that was not passed, no sample line and no brand line', () => {
    expect(markup).not.toContain('Scorecard');
    expect(markup).not.toContain('Sample data');
    expect(markup).not.toContain('Pramaan');
  });

  it('says it in Hindi', () => {
    const hi = render(run(), 'hi');
    expect(hi).toContain('एक जाँच का रिकॉर्ड');
    expect(hi).toContain('फ़ैसला बाकी');
    expect(hi).toContain('मॉडल कॉल');
    expect(hi).not.toContain('मंज़ूरी');
    expect(hi).toContain('दूसरी जाँच');
    expect(hi).toContain('सहमत');
    expect(hi).toContain('बने दिखे');
  });
});

describe('a check with no model', () => {
  it('says nothing was looked at and shows no count and no table', () => {
    const none = render(run({ mode: 'standin', findings: [], marks: [] }));
    expect(none).toContain('No AI model is connected.');
    expect(none).toContain('Nothing looked at this picture.');
    expect(none).not.toContain('<table');
    expect(none).not.toContain('need a person');
    expect(none).not.toContain('Model calls');
  });
});

describe('with a scorecard', () => {
  it('adds the planted, caught, missed and false alarms the caller knows', () => {
    const marked = render(run(), 'en', { planted: 8, caught: 5, missed: 3, falseAlarms: 0 });
    expect(marked).toContain('Scorecard: 8 defects were planted in this view. 5 caught, 3 missed, 0 false alarms.');
  });
});
