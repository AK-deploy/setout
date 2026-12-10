import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { demoProject } from '../../../../shared/demo';
import type { Finding } from '../../../../shared/findings';
import { shotPage } from '../draw/testing/shot';
import { ResultSheet } from './ResultSheet';
import { decision, eight, finding, five, mark, passes, render, run } from './testing';

vi.mock('../draw/useRunImage', () => ({ useRunImage: () => ({ state: 'ready', url: 'blob:picture' }) }));

const base = '/checks/x';

function sheet(findings: Finding[], lang: 'en' | 'hi' = 'en', opt: { project?: boolean; over?: Parameters<typeof run>[1]; notice?: string } = {}): string {
  const r = run(findings, opt.over ?? {});
  return render(
    createElement(ResultSheet, {
      run: r,
      base,
      ...(opt.project === false ? {} : { project: demoProject() }),
      ...(opt.notice ? { notice: createElement('p', { className: 'tell' }, opt.notice) } : {}),
    }),
    lang,
  );
}

const at = (markup: string, needle: string) => {
  const i = markup.indexOf(needle);
  expect(i, needle).toBeGreaterThanOrEqual(0);
  return i;
};
const between = (markup: string, from: string, to: string) => markup.slice(at(markup, from), markup.indexOf(to, at(markup, from)));
const footer = (markup: string) => markup.slice(markup.indexOf('<footer'), markup.indexOf('</footer>'));
const view = { focalPx: 1248, atM: 19, eye: [-4.5, 21.5], towards: [0.503, -0.864] };
// A mark that stands on a column of the demo project: only then can the drawing be laid over the picture.
const marks = [{ ...mark(19), elementId: 'COL-S2-B3' }];
const upload = { view, marks } as unknown as Parameters<typeof run>[1];
const virtual = { source: 'virtual', view, marks } as unknown as Parameters<typeof run>[1];

/** The seen words: text outside sr elements and attribute values, without figures, marks and single characters. */
function seenWords(markup: string): string[] {
  const text = markup
    .replace(/<svg[\s\S]*?<\/svg>/g, ' ')
    .replace(/<(\w+)[^>]*class="sr"[^>]*>[\s\S]*?<\/\1>/g, ' ')
    .replace(/<[^>]*>/g, ' ');
  return text
    .split(/\s+/)
    .filter((x) => x.length > 1 && !/^[A-Z]{0,3}-?\d[\d.:+\-×]*[A-Za-z]{0,2}$/.test(x));
}

describe('something needs a person', () => {
  const markup = sheet(eight(), 'en', { over: virtual });

  it('is one sheet in the order head, field, foot', () => {
    expect(markup.startsWith('<div class="page s3">')).toBe(true);
    const order = ['<header class="head">', 'class="r-top"', 'class="r-pic"', '<main class="field"', 'class="r-head"', '<footer class="tb">'].map((n) => at(markup, n));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    const field = between(markup, '<main class="field"', '</main>');
    expect(field.split('class="gh"').length - 1).toBe(2);
    expect(field).toContain('class="r-end rows"');
  });

  it('has one h1, the count', () => {
    expect(markup.split('<h1').length - 1).toBe(1);
    expect(markup).toContain('aria-label="8 of 75 need a person"');
  });

  it('names the job, the place and the view in the title block, and goes back to the site', () => {
    const foot = footer(markup);
    expect(foot).toContain('Shanti Residency Block A');
    expect(foot).toContain('Baner, Pune');
    expect(foot).toContain('<span class="m" role="img" aria-label="View P1">P1</span>');
    expect(foot).toContain('href="/site"');
  });

  it('holds one inked key, Start with, ending in the plate of 19', () => {
    const foot = footer(markup);
    expect(foot.split('class="key').length - 1).toBe(1);
    expect(foot).toContain('key--ink');
    expect(foot).toContain('Start with');
    expect(foot).toContain('href="/checks/x?n=19"');
    expect(foot).toMatch(/class="plate plate--nb"[^>]*>19</);
  });
});

describe('the switch', () => {
  const head = (markup: string) => between(markup, '<header class="head">', '</header>');

  it('is one radio group named Picture with the site and the drawing', () => {
    const h = head(sheet(eight(), 'en', { over: virtual }));
    expect(h.split('role="radiogroup"').length - 1).toBe(1);
    expect(h).toContain('aria-label="Picture"');
    expect(h).toContain('class="cut sd"');
    expect(h.split('role="radio"').length - 1).toBe(2);
    expect(h).toMatch(/aria-checked="true"[^>]*>Virtual site</);
    expect(h).toMatch(/aria-checked="false"[^>]*>Drawing</);
  });

  it('is in Hindi', () => {
    const h = head(sheet(eight(), 'hi', { over: virtual }));
    expect(h).toContain('वर्चुअल साइट');
    expect(h).toContain('ड्रॉइंग');
  });

  it('reads Site for an uploaded photo', () => {
    expect(head(sheet(eight(), 'en', { over: upload }))).toMatch(/aria-checked="true"[^>]*>Site</);
  });

  it('is not drawn without the project, with no stored view, or with no model', () => {
    expect(sheet(eight(), 'en', { project: false, over: virtual })).not.toContain('role="radiogroup"');
    expect(sheet(eight(), 'en', { over: { ...virtual, view: undefined } })).not.toContain('role="radiogroup"');
    expect(sheet([], 'en', { over: { ...virtual, mode: 'standin' } })).not.toContain('role="radiogroup"');
  });
});

describe('nothing about the inside', () => {
  it('holds none of the model, the seconds, the money or the scorecard', () => {
    for (const markup of [sheet(eight(), 'en', { over: virtual }), sheet(eight(), 'hi', { over: virtual }), sheet(five(), 'en'), sheet([], 'en', { over: { mode: 'standin' } })]) {
      for (const word of ['gemini', 'seconds', ' s<', '₹', 'Rs', 'tokens', 'calls', 'Two looks', 'Second look', 'Confidence', 'saw:', 'rule table', 'Scorecard', 'planted', 'sign-off', 'Show the drawing', 'Worst first']) {
        expect(markup, word).not.toContain(word);
      }
      expect(markup.replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<[^>]*>/g, ' ')).not.toMatch(/\d\.\d\d/);
      for (const cls of ['class="quiet', 'class="capband', 'class="lang"', 'class="hdr"', 'class="btn']) expect(markup, cls).not.toContain(cls);
    }
  });
});

describe('the word budget', () => {
  it('is at most 26 words and 5 for each finding', () => {
    const markup = sheet(eight(), 'en', { over: virtual });
    expect(seenWords(markup).length).toBeLessThanOrEqual(26 + 5 * 8);
    const text = markup.replace(/<(\w+)[^>]*class="sr"[^>]*>[\s\S]*?<\/\1>/g, ' ').replace(/<svg[\s\S]*?<\/svg>/g, ' ');
    for (const node of text.split(/<[^>]*>/).map((x) => x.trim()).filter((x) => x !== '')) expect(node, node).not.toMatch(/[.?!]$/);
  });
});

describe('one decided', () => {
  it('reads Next with the plate of the next undecided finding', () => {
    const markup = sheet(eight().map((f) => (f.n === 19 ? { ...f, decision: decision('confirmed') } : f)));
    const foot = footer(markup);
    expect(foot).toContain('Next');
    expect(foot).not.toContain('Start with');
    expect(foot).toContain('href="/checks/x?n=56"');
    expect(foot).toMatch(/class="plate plate--nb"[^>]*>56</);
  });

  it('reads Day report when every finding is decided', () => {
    const markup = sheet(eight().map((f) => (f.status === 'as_designed' ? f : { ...f, decision: decision('confirmed') })));
    const foot = footer(markup);
    expect(foot).toContain('Day report');
    expect(foot).toContain('pg-record');
    expect(foot).toContain('href="/checks?report=shanti-a"');
  });
});

describe('nothing to review', () => {
  const markup = sheet(passes(1, 70), 'en', { over: virtual });

  it('counts 0 of 70, shows no list, and offers another view', () => {
    expect(markup).toContain('aria-label="0 of 70 need a person"');
    expect(markup).not.toContain('class="gh"');
    expect(markup).toMatch(/class="fig">70</);
    expect(markup).toContain('class="page s3 s3--none"');
    const foot = footer(markup);
    expect(foot).toContain('Check another view');
    expect(foot).toContain('href="/site"');
  });
});

describe('not assessed', () => {
  const markup = sheet([...five(), finding(300, 'not_assessed'), finding(301, 'not_assessed'), finding(302, 'not_assessed')], 'en', { over: { firstLooks: { calls: 5, failed: 3 } } });

  it('says how many, why, and how to check again', () => {
    expect(markup).toMatch(/class="fig">3</);
    expect(markup).toContain('not assessed');
    expect(markup).toContain('The model did not answer 3 of 5 calls.');
    expect(markup).toMatch(/href="\/a\/shanti-a\/P1"[^>]*><span>Check again</);
  });
});

describe('no model', () => {
  const markup = sheet([], 'en', { over: { mode: 'standin' } });

  it('is one state with the saving key and the Details row', () => {
    expect(markup.split('<h1').length - 1).toBe(1);
    expect(markup).toContain('<h1 class="state-what">No AI model is connected.</h1>');
    expect(markup).toContain('Nothing looked at this picture.');
    expect(markup).not.toContain('class="count"');
    expect(markup).not.toContain('class="flist"');
    expect(markup).not.toContain('role="radiogroup"');
    expect(markup).toContain('s3--no-model');
    expect(footer(markup)).toContain('Save picture');
    expect(markup).toContain('view=record');
    expect(markup).not.toMatch(/placeholder|sample/i);
  });
});

describe('in Hindi', () => {
  const markup = sheet(eight(), 'hi', { over: virtual });

  it('says its words in Hindi', () => {
    for (const word of ['75 में से', 'ख़ुद देखें', 'बने दिखे', 'नहीं बना', 'तय नहीं हो सका', 'ब्योरा', 'शुरू करें']) expect(markup, word).toContain(word);
  });

  it('has no Latin letters in the seen words but marks and names', () => {
    const allowed = /^(Shanti|Residency|Block|A|Baner,|Pune)$|\d/;
    for (const word of seenWords(markup)) if (/[A-Za-z]/.test(word)) expect(word, word).toMatch(allowed);
  });
});

describe('a notice', () => {
  it('stands in the field after the Details row', () => {
    const field = between(sheet(eight(), 'en', { notice: 'Saved' }), '<main class="field"', '</main>');
    expect(at(field, 'Saved')).toBeGreaterThan(at(field, 'view=record'));
  });
});

describe('the sheet', () => {
  it('holds the laptop query and no fixed picture ratio', () => {
    const css = readFileSync(resolve(process.cwd(), 'web/src/ui/result/s3.css'), 'utf8');
    expect(css).toContain('(min-width: 960px), (orientation: landscape) and (max-height: 540px)');
    expect(css).not.toContain('aspect-ratio: 1130');
  });

  it('is written to look at', () => {
    const css = ['web/src/styles/system.css', 'web/src/ui/draw/draw.css', 'web/src/ui/draw/keyplan.css', 'web/src/ui/draw/rings.css', 'web/src/ui/result/s3.css'];
    shotPage('result-sheet', sheet(eight(), 'en', { over: virtual }), css);
    shotPage('result-sheet-hi', sheet(eight(), 'hi', { over: virtual }), css, { lang: 'hi' });
  });
});
