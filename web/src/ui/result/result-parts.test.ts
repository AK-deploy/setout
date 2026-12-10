import { createElement as h } from 'react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { demoProject } from '../../../../shared/demo';
import { shotPage } from '../draw/testing/shot';
import { Count, DetailsRow, FindingList, NotAssessedRow, SeenRow } from './ResultParts';
import { resultOf } from './model';
import { count, decision, eight, finding, render, run } from './testing';

const hrefFor = (n: number) => `/checks/x?n=${n}`;
const view = () => resultOf(run(eight()));
const bare = (markup: string) => markup.replace(/<svg[\s\S]*?<\/svg>/g, '');
const rowOf = (markup: string, n: number): string => [...markup.matchAll(/<a [^>]*data-n="(\d+)"[^>]*>[\s\S]*?<\/a>/g)].find((m) => m[1] === String(n))?.[0] ?? '';

describe('Count', () => {
  it('is one h1 whose name is the whole sentence, with the numeral and the two parts hidden from a screen reader', () => {
    const m = render(h(Count, { n: 8, total: 75 }));
    expect(count(m, '<h1')).toBe(1);
    expect(m).toContain('<h1 class="count" aria-label="8 of 75 need a person">');
    expect(m).toContain('<span class="t-mark" aria-hidden="true">8</span>');
    expect(m).toContain('<span class="cw" aria-hidden="true">');
    expect(m).toContain('<span class="t-title">of 75</span>');
    expect(m).toContain('<span class="t-title">need a person</span>');
    expect(m).not.toContain('.');
    expect(m).not.toContain('sign-off');
  });

  it('says it in Hindi, and in the singular for one', () => {
    const hi = render(h(Count, { n: 8, total: 75 }), 'hi');
    expect(hi).toContain('aria-label="75 में से 8 ख़ुद देखें"');
    expect(hi).toContain('<span class="t-title">75 में से</span>');
    expect(hi).toContain('<span class="t-title">ख़ुद देखें</span>');
    const one = render(h(Count, { n: 1, total: 75 }));
    expect(one).toContain('needs a person');
    expect(one).toContain('aria-label="1 of 75 needs a person"');
  });
});

describe('SeenRow', () => {
  it('is the eye, the number and the words, with the sentence as the eye\'s name only', () => {
    const m = render(h(SeenRow, { view: view(), hrefFor }));
    expect(m).toContain('<button type="button" class="seenrow" aria-expanded="false">');
    expect(m).toContain('<span class="seen" role="img" aria-label="Seen built. Position and size not checked.">');
    expect(m).toContain('pg-eye');
    expect(m).toContain('<span class="fig">67</span> seen built');
    expect(m).toContain('pg-plus');
    expect(m.indexOf('pg-eye')).toBeLessThan(m.indexOf('class="fig"'));
    expect(m.indexOf('class="fig"')).toBeLessThan(m.indexOf('pg-plus'));
    const seen = m.replace(/<[^>]*>/g, '').replace(/aria-label="[^"]*"/g, '');
    expect(seen).not.toContain('.');
    expect(seen).not.toContain('Position');
    expect(seen).not.toContain('checked');
  });

  it('says it in Hindi', () => {
    const m = render(h(SeenRow, { view: view(), hrefFor }), 'hi');
    expect(m).toContain('aria-label="बना दिखा। जगह और साइज़ की जाँच नहीं हुई।"');
    expect(m).toContain('बने दिखे');
  });

  it('is nothing when no element was seen built', () => {
    expect(render(h(SeenRow, { view: resultOf(run([finding(19, 'missing')])), hrefFor }))).toBe('');
  });
});

describe('FindingList', () => {
  const project = demoProject();
  const findings = eight();
  const m = render(h(FindingList, { view: resultOf(run(findings)), project, hrefFor }));

  it('has a head with its count over each group, worst first', () => {
    expect(count(m, '<h2 class="gh"')).toBe(2);
    expect(m).toContain('Not built');
    expect(m).toContain('<span class="fig">3</span>');
    expect(m).toContain('Cannot judge');
    expect(m).toContain('<span class="fig">5</span>');
    expect(m.indexOf('Not built')).toBeLessThan(m.indexOf('Cannot judge'));
  });

  it('has a link for each finding with its plate, its name and place, and its number', () => {
    expect(count(m, 'class="frow"')).toBe(8);
    const order = [...m.matchAll(/data-n="(\d+)"/g)].map((x) => Number(x[1]));
    expect(order).toEqual(resultOf(run(findings)).need.map((f) => f.n));
    for (const n of order) expect(m).toContain(`href="${hrefFor(n)}"`);
    const r19 = rowOf(m, 19);
    expect(r19).toContain('class="plate plate--nb"');
    expect(r19).toContain('<span class="t-title">Column B3</span>');
    expect(r19).toContain('<span class="t-min">');
    expect(r19).toContain('aria-label="19, Column B3, second floor, not built"');
    expect(rowOf(m, 2)).toContain('class="plate plate--cj"');
  });

  it('draws a small key plan only for an element the project holds, and hides it from a screen reader', () => {
    expect(count(rowOf(m, 19), 'kp-mini')).toBe(1);
    expect(rowOf(m, 19)).toContain('aria-hidden="true"');
    expect(rowOf(m, 56)).not.toContain('<svg');
    expect(count(render(h(FindingList, { view: resultOf(run(findings)), hrefFor })), '<svg')).toBe(0);
  });

  it('says nothing about a second look, a confidence or a figure with decimals', () => {
    const words = bare(m);
    for (const word of ['agree', 'Confidence', 'Two looks']) expect(words).not.toContain(word);
    expect(words).not.toMatch(/\d\.\d\d/);
  });

  it('marks a confirmed row with a tick and a dismissed one with a struck ink plate', () => {
    const f = eight();
    f[0] = { ...f[0]!, decision: decision('confirmed') };
    f[1] = { ...f[1]!, decision: decision('dismissed') };
    const d = render(h(FindingList, { view: resultOf(run(f)), project, hrefFor }));
    const confirmed = rowOf(d, 19);
    expect(confirmed).toContain('data-decided="confirmed"');
    expect(confirmed).toContain('pg-tick');
    expect(confirmed).toContain('fdec');
    expect(confirmed).toContain(', Confirmed"');
    const dismissed = rowOf(d, 56);
    expect(dismissed).toContain('data-decided="dismissed"');
    expect(dismissed).toContain('class="plate plate--ok is-off"');
    expect(dismissed).not.toContain('plate--nb');
    expect(dismissed).toContain(', False alarm"');
    expect(rowOf(render(h(FindingList, { view: resultOf(run(f)), project, hrefFor }), 'hi'), 19)).toContain('पुष्टि हुई"');
  });
});

describe('NotAssessedRow', () => {
  const items = [finding(3, 'not_assessed'), finding(4, 'not_assessed'), finding(5, 'not_assessed')];
  const why = { n: 3, failed: 3, calls: 5, reasons: ['The model is overloaded.'] };
  const m = render(h(NotAssessedRow, { items, why, again: '/site', hrefFor }));

  it('says how many, why and the way to check again, all open', () => {
    expect(m).toContain('<span class="fig">3</span> not assessed');
    expect(m).toContain('<p class="why">The model did not answer 3 of 5 calls.</p>');
    expect(m).toContain('<p class="why" lang="en">The model is overloaded.</p>');
    expect(m).toContain('class="key key--tool"');
    expect(m).toContain('href="/site"');
    expect(m).toContain('Check again');
    expect(m.indexOf('class="why"')).toBeGreaterThan(m.indexOf('</button>'));
  });

  it('keeps the elements behind the plus', () => {
    expect(m).toContain('aria-expanded="false"');
    expect(m).not.toContain('elinks');
    expect(render(h(NotAssessedRow, { items, why, again: '/site', hrefFor }), 'hi')).toContain('जाँचे नहीं गए');
  });

  it('is nothing when every element was assessed', () => {
    expect(render(h(NotAssessedRow, { items: [], again: '/site', hrefFor }))).toBe('');
  });
});

describe('DetailsRow', () => {
  it('is one link to the Details sheet', () => {
    const m = render(h(DetailsRow, { to: '/checks/x?view=record' }));
    expect(m).toContain('<div class="r-end rows">');
    expect(count(m, '<a ')).toBe(1);
    expect(m).toContain('class="recrow"');
    expect(m).toContain('href="/checks/x?view=record"');
    expect(m).toContain('pg-doc');
    expect(m).toContain('Details');
    expect(m).not.toMatch(/gemini|claude|\d\s?s\b|₹/i);
    expect(render(h(DetailsRow, { to: '/x' }), 'hi')).toContain('ब्योरा');
  });
});

describe('the sheet', () => {
  const css = readFileSync(resolve(process.cwd(), 'web/src/ui/result/s3.css'), 'utf8');
  it('is of the new language and holds the sizes it should', () => {
    expect(css.split('\n')[0]).toBe('/* S3, the result of a check: the count as the heading, what a pass means, the list worst first. */');
    expect(css).not.toContain('#');
    expect(css).not.toContain('html[');
    expect(css).not.toContain('112px');
    expect(css).toMatch(/\.seenrow \{[^}]*min-height: (5\d|[6-9]\d)px/);
    const strike = /\.is-off \{[^}]*background-image: ([^;]*);/.exec(css)![1]!;
    const colours = strike.replace(/calc\([^)]*\)/g, '').replace(/linear-gradient|to top right|transparent|var\(--ink\)|[(),\s]/g, '');
    expect(colours).toBe('');
  });

  it('writes the still page', () => {
    const v = view();
    const project = demoProject();
    const css = ['web/src/styles/system.css', 'web/src/ui/draw/draw.css', 'web/src/ui/draw/keyplan.css', 'web/src/ui/result/s3.css'];
    const markup = `<div class="page go s3"><div class="r-head">${render(h(Count, { n: 8, total: 75 }))}${render(h(SeenRow, { view: v, hrefFor }))}</div>${render(h(FindingList, { view: v, project, hrefFor }))}${render(h(DetailsRow, { to: '/checks/x?view=record' }))}</div>`;
    shotPage('result-parts', markup, css);
    expect(markup).toContain('class="count"');
  });
});
