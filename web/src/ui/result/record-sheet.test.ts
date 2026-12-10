import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { demoProject } from '../../../../shared/demo';
import type { Finding } from '../../../../shared/findings';
import { shotPage } from '../draw/testing/shot';
import { RecordSheet } from './RecordSheet';
import { resultOf } from './model';
import { decision, eight, finding, render, run } from './testing';

const base = '/checks/x';
const MODEL = 'gemini-3.5-flash';

function sheet(findings: Finding[], n: number | undefined, lang: 'en' | 'hi' = 'en', over: Parameters<typeof run>[1] = {}): string {
  const r = run(findings, over);
  const f = n === undefined ? undefined : findings.find((x) => x.n === n);
  return render(createElement(RecordSheet, { run: r, view: resultOf(r), base, project: demoProject(), ...(f ? { finding: f } : {}) }), lang);
}

const at = (markup: string, needle: string) => {
  const i = markup.indexOf(needle);
  expect(i, needle).toBeGreaterThanOrEqual(0);
  return i;
};

describe('the Details of finding 19', () => {
  const markup = sheet(eight(), 19);

  it('is a ruled schedule under a hidden heading, in the order of the plan', () => {
    expect(markup.startsWith('<div class="page rec">')).toBe(true);
    expect(markup).toContain('<h1 class="sr">Details</h1>');
    expect(markup).toContain('<dl class="rows rec-rows"');
    const order = ['>Confidence<', '>Second look<', '>Decided by<', `>${MODEL} saw<`, '>From the rule table<', '>Check id<'].map((l) => at(markup, l));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('draws the confidence as a string with its figure', () => {
    expect(markup).toContain('<svg class="conf');
    expect(markup).toContain('aria-label="Confidence high: seen by eye."');
    expect(markup).toContain('>0.96<');
  });

  it('reads the second look and the model in quotation marks as plain text', () => {
    expect(markup).toContain('Two looks agree');
    expect(markup).toContain('<q lang="en">No column is visible at B3.</q>');
  });

  it('gives the rule table its severity, the reason and each standard on a line of its own', () => {
    expect(markup).toContain('High severity.');
    expect(markup).toContain('A column that is not there leaves the beams and slab above it without their support.');
    expect(markup).toContain('Stop loading that bay until the structural engineer has seen it.');
    expect(markup).toContain('<span class="rec-line">IS 456:2000 (plain and reinforced concrete)</span>');
    expect(markup).toContain('<span class="rec-line">IS 13920:2016 (ductile detailing)</span>');
  });

  it('holds the rows of the check', () => {
    expect(markup).toContain(`>${MODEL}<`);
    expect(markup).toContain('96 s');
    expect(markup).toMatch(/₹\s?3\.97|Rs\.? ?3\.97|3\.97/);
  });
});

describe('what is absent is not shown', () => {
  it('a finding with no note has no saw row', () => {
    expect(sheet(eight(), 56)).not.toContain(' saw<');
  });

  it('a finding not assessed has no Confidence and no Decided by row', () => {
    const markup = sheet([finding(9, 'not_assessed')], 9);
    expect(markup).not.toContain('>Confidence<');
    expect(markup).not.toContain('>Decided by<');
  });

  it('a pass has no rule table row and says Seen built with the outline error of the check', () => {
    const markup = sheet(eight(), 200);
    expect(markup).not.toContain('From the rule table');
    expect(markup).toContain('>Seen built<');
    expect(markup).toContain('Seen built. Position and size not checked from this photo.');
    expect(markup).toContain('The outline is placed within about 17 cm, so a smaller shift cannot be seen here even by eye.');
  });

  it('a pass of a check with no outline error has no second sentence', () => {
    const markup = sheet(eight(), 200, 'en', { view: undefined });
    expect(markup).toContain('Seen built. Position and size not checked from this photo.');
    expect(markup).not.toContain('The outline is placed within');
  });

  it('an undecided finding has no A person decided row; a confirmed one has it', () => {
    expect(sheet(eight(), 19)).not.toContain('A person decided');
    const confirmed = eight().map((f) => (f.n === 19 ? { ...f, decision: decision('confirmed') } : f));
    expect(sheet(confirmed, 19)).toContain('>A person decided<');
    const dismissed = eight().map((f) => (f.n === 19 ? { ...f, decision: decision('dismissed') } : f));
    expect(sheet(dismissed, 19)).toContain('False alarm, off the day report');
  });
});

describe('the record an agent receives', () => {
  it('says its line and the loading state, and holds no JSON before a request has answered', () => {
    const markup = sheet(eight(), 19);
    expect(markup).toContain('The same finding, as an agent receives it over MCP');
    expect(markup).toContain('class="state');
    expect(markup).not.toContain('<pre');
  });
});

describe('the title block', () => {
  const markup = sheet(eight(), 19);
  it('names the sheet and the element, with the plate of the finding', () => {
    const foot = markup.slice(markup.indexOf('<footer'));
    expect(foot).toContain('Details');
    expect(foot).toContain('Column B3');
    expect(foot).toContain('class="plate plate--nb"');
    expect(foot).toContain('>19<');
    expect(foot).not.toContain('class="m"');
  });
  it('goes back to the finding and carries no action', () => {
    expect(markup).toContain('href="/checks/x?n=19"');
    expect(markup).not.toContain('class="tb-act"');
  });
});

describe('in Hindi', () => {
  const markup = sheet(eight(), 19, 'hi');
  it('says its words in Hindi and keeps the model in English', () => {
    for (const word of ['ब्योरा', 'भरोसा', 'दूसरी जाँच', 'दोनों जाँच सहमत', 'नियम तालिका से', 'गंभीर।']) expect(markup).toContain(word);
    expect(markup).toContain('<q lang="en">No column is visible at B3.</q>');
  });
});

describe('the record of a check', () => {
  const markup = sheet(eight(), undefined);
  it('holds the rows of the check and no panel and no quotation', () => {
    for (const label of ['>Check id<', '>Model<', '>Time<', '>Cost<']) expect(markup).toContain(label);
    expect(markup).toContain('f'.repeat(64));
    expect(markup).not.toContain('class="panel"');
    expect(markup).not.toContain('<q');
  });
  it('names the project and goes back to the check', () => {
    const foot = markup.slice(markup.indexOf('<footer'));
    expect(foot).toContain('Details');
    expect(foot).toContain('Shanti Residency Block A');
    expect(foot).toContain('>P1<');
    expect(foot).toContain('href="/checks/x"');
  });
});

describe('the sheet', () => {
  const css = readFileSync(resolve(process.cwd(), 'web/src/ui/result/record.css'), 'utf8');
  it('has no old-look first line and no hex colour', () => {
    expect(css.split('\n')[0]).toBe('/* The Details sheet: the record of a check or of one finding, a ruled schedule. Off the main path. */');
    expect(css).not.toContain('#');
  });
  it('writes the still page', () => {
    const page = sheet(eight(), 19);
    shotPage('record-sheet', page.replace('class="page rec"', 'class="page go rec"'), ['web/src/styles/system.css', 'web/src/ui/result/record.css']);
    expect(page).toContain('page rec');
  });
});
