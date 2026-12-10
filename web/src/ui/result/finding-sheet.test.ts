import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { demoProject } from '../../../../shared/demo';
import type { Finding } from '../../../../shared/findings';
import { shotPage } from '../draw/testing/shot';
import { evidenceHeight } from './evidence-size';
import { FindingSheet } from './FindingSheet';
import { resultOf } from './model';
import { eight, finding, render, run } from './testing';

vi.mock('../draw/useRunImage', () => ({ useRunImage: () => ({ state: 'ready', url: 'blob:picture' }) }));

const base = '/checks/x';

function sheet(
  findings: Finding[],
  n: number,
  lang: 'en' | 'hi' = 'en',
  opt: { project?: boolean; over?: Parameters<typeof run>[1] } = {},
): string {
  const r = run(findings, opt.over ?? {});
  const f = findings.find((x) => x.n === n);
  if (!f) throw new Error(`no finding ${n}`);
  return render(
    createElement(FindingSheet, {
      run: r,
      finding: f,
      view: resultOf(r),
      base,
      onRun: () => undefined,
      ...(opt.project === false ? {} : { project: demoProject() }),
    }),
    lang,
  );
}

const at = (markup: string, needle: string) => {
  const i = markup.indexOf(needle);
  expect(i, needle).toBeGreaterThanOrEqual(0);
  return i;
};

/** The markup between two needles, from the first to the first after it. */
const between = (markup: string, from: string, to: string) => markup.slice(at(markup, from), markup.indexOf(to, at(markup, from)));

/** What is outside the title block and outside attribute values. */
const outsideTitleBlock = (markup: string) => markup.slice(0, markup.indexOf('<footer')).replace(/<[^>]*>/g, ' ');

describe('finding 19, not built', () => {
  const markup = sheet(eight(), 19);

  it('is one sheet in the order head, field, panel, foot', () => {
    expect(markup.slice(markup.indexOf('<div class="page')).startsWith('<div class="page s4">')).toBe(true);
    const order = ['<nav class="strip"', '<h1 class="t-answer f-h">Not built</h1>', 'class="sev sev--high"', 'role="img"', '<main class="field"', '<section class="panel">', '<footer'].map((n) => at(markup, n));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(markup.split('<h1').length - 1).toBe(1);
  });

  it('opens with the strip of plates, 19 current', () => {
    expect(markup).toMatch(/<a [^>]*class="plate plate--nb plate--l is-cur"[^>]*aria-current="true"[^>]*>19<\/a>/);
  });

  it('says the severity and names the key plan with its view', () => {
    expect(markup).toContain('Serious');
    expect(markup).toContain('aria-label="Key plan: Column B3, seen from P1"');
  });

  it('holds the pair of pictures in the field', () => {
    const field = between(markup, '<main class="field"', '</main>');
    expect(field).toContain('class="evs-host"');
    expect(field).toContain('class="pair evs"');
  });

  it('holds the reason, the standards and Details in the panel', () => {
    const panel = between(markup, '<section class="panel">', '</section>');
    expect(panel).toContain('<p class="why">');
    expect(panel).toContain('A column that is not there leaves the beams and slab above it without their support.');
    expect(panel).toContain('Stop loading that bay until the structural engineer has seen it.');
    expect(panel).toContain('<p class="ref fig">IS 456:2000, IS 13920:2016</p>');
    expect(panel.split('class="recrow"').length - 1).toBe(1);
    expect(panel).toContain('href="/checks/x?n=19&amp;view=record"');
    expect(panel).toContain('pg-doc');
    expect(panel).toContain('Details');
  });

  it('names the element in the title block, with its number and the way back', () => {
    const foot = markup.slice(markup.indexOf('<footer'));
    expect(foot).toContain('Column B3');
    expect(foot).toContain('second floor');
    expect(foot).toContain('<span class="m" role="img" aria-label="Finding 19">19</span>');
    expect(foot).toContain('href="/checks/x"');
  });
});

describe('each fact once', () => {
  it('names the element in the title block only', () => {
    for (const lang of ['en', 'hi'] as const) {
      const text = outsideTitleBlock(sheet(eight(), 19, lang));
      expect(text).not.toContain('Column B3');
      expect(text).not.toContain('कॉलम B3');
      expect(text).not.toContain('second floor');
      expect(text).not.toContain('दूसरी मंज़िल');
    }
  });
});

describe('nothing about the inside', () => {
  it('holds none of the model, the confidence, the two looks or the rule table', () => {
    const all = [...[19, 2].flatMap((n) => [sheet(eight(), n, 'en'), sheet(eight(), n, 'hi')]), sheet(eight(), 200, 'en')];
    for (const markup of all) {
      for (const word of ['gemini', 'saw:', 'No column is visible', 'rule table', 'Two looks', 'Confidence', 'confidence', 'seen by eye', 'Decided by', 'severity.', 'SHA', 'Sources and record', '₹', 'Rs', ' s<']) {
        expect(markup, word).not.toContain(word);
      }
      expect(markup.replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<[^>]*>/g, ' ')).not.toMatch(/\d\.\d\d/);
      for (const cls of ['class="conf"', 'class="said', 'class="more', 'class="hdr', 'class="btn']) expect(markup, cls).not.toContain(cls);
    }
  });
});

describe('cannot judge (finding 2)', () => {
  const markup = sheet(eight(), 2);

  it('answers Cannot judge with a moderate severity', () => {
    expect(markup).toContain('<h1 class="t-answer f-h">Cannot judge</h1>');
    expect(markup).toContain('class="sev sev--med"');
    expect(markup).toContain('Moderate');
  });

  it('gives the first sentence of the reason only, and the standards', () => {
    expect(markup).toContain('Edge protection keeps people from falling off the working slab.');
    expect(markup).not.toContain('clearly enough');
    expect(markup).toContain('<p class="ref fig">IS 4912:1978, BOCW Central Rules, 1998</p>');
  });

  it('shows the plate of 2 as a broken-edge plate and current', () => {
    expect(markup).toMatch(/<a [^>]*class="plate plate--cj plate--l is-cur"[^>]*>2<\/a>/);
  });
});

describe('in Hindi', () => {
  const markup = sheet(eight(), 19, 'hi');

  it('says the answer, the severity, the reason, Details and the marks in Hindi', () => {
    expect(markup).toContain('नहीं बना');
    expect(markup).toContain('गंभीर');
    expect(markup).toContain('जो कॉलम नहीं बना, ');
    expect(markup).toContain('ब्योरा');
    expect(markup).toContain('नतीजा 19');
    expect(markup).toContain('की प्लान: कॉलम B3, P1 से');
  });

  it('gives the Hindi of the first sentence for a finding that cannot be judged, with no lang="en" on it', () => {
    const cannot = sheet(eight(), 2, 'hi');
    expect(cannot).toContain('तय नहीं हो सका');
    expect(cannot).toContain('मध्यम');
    expect(cannot).toContain('किनारे की रेलिंग लोगों को काम वाली स्लैब से गिरने से बचाती है।');
    expect(between(cannot, '<p class="why"', '</p>')).not.toContain('lang="en"');
  });

  it('marks a reason the code table has no Hindi for as English', () => {
    const odd = [finding(3, 'missing', { why: 'A sentence the table has no Hindi for.' })];
    expect(sheet(odd, 3, 'hi')).toContain('<p class="why" lang="en">A sentence the table has no Hindi for.</p>');
  });
});

describe('a pass', () => {
  it('is Seen built with the eye and no sentence', () => {
    const markup = sheet(eight(), 200);
    expect(markup).toContain('<h1 class="t-answer f-h">Seen built</h1>');
    expect(markup).toContain('<span class="seen" role="img" aria-label="Seen built. Position and size not checked.">');
    expect(markup).toContain('pg-eye');
    expect(markup).not.toContain('class="sev');
    expect(markup).not.toContain('class="why"');
    expect(markup).not.toContain('class="ref');
  });

  it('handed to a person at low confidence gives the product reason, in English marked as such in Hindi', () => {
    const low = [finding(7, 'as_designed', { confidence: 0.55 })];
    expect(sheet(low, 7)).toContain('<p class="why">The check passed this element, but with low confidence.</p>');
    expect(sheet(low, 7, 'hi')).toContain('<p class="why" lang="en">The check passed this element, but with low confidence.</p>');
  });
});

describe('not assessed', () => {
  const why = 'The model gave no answer for this element. Check it by eye.';
  const markup = sheet([finding(4, 'not_assessed', { why })], 4);

  it('says Not assessed with its reason and no severity', () => {
    expect(markup).toContain('<h1 class="t-answer f-h">Not assessed</h1>');
    expect(markup).toContain(`<p class="why">${why}</p>`);
    expect(markup).not.toContain('class="sev');
  });
});

describe('no project', () => {
  const markup = sheet(eight(), 19, 'en', { project: false });

  it('draws no key plan and no pair, and the rest stands', () => {
    expect(markup).not.toContain('Key plan');
    expect(markup).not.toContain('class="pair');
    expect(markup).toContain('<h1 class="t-answer f-h">Not built</h1>');
    expect(markup).toContain('class="recrow"');
    expect(markup).toContain('class="evs-host"');
  });
});

describe('the word budget', () => {
  it('keeps the English page of finding 19 within 28 seen words, the reason left out', () => {
    const markup = sheet(eight(), 19).replace(/<p class="why">[\s\S]*?<\/p>/, '');
    const seen = markup
      .replace(/<svg[\s\S]*?<\/svg>/g, ' ')
      .replace(/<div class="zones[\s\S]*?<\/div>/g, ' ')
      .replace(/<[^>]*>/g, ' ')
      .split(/\s+/)
      .filter((word) => /[A-Za-z]/.test(word));
    expect(seen.length, seen.join(' ')).toBeLessThanOrEqual(28);
  });
});

describe('evidenceHeight', () => {
  it('is square on a phone, fills the field on a laptop, and is never under 120', () => {
    expect(evidenceHeight(360, 0, false)).toBe(161);
    expect(evidenceHeight(320, 0, false)).toBe(141);
    expect(evidenceHeight(800, 600, true)).toBe(552);
    expect(evidenceHeight(100, 100, false)).toBe(120);
    expect(evidenceHeight(800, 100, true)).toBe(120);
  });
});

describe('the sheet', () => {
  const css = readFileSync(resolve(process.cwd(), 'web/src/ui/result/s4.css'), 'utf8');

  it('is of the new language and writes its own classes only', () => {
    expect(css.split('\n')[0]).toBe('/* S4, one finding: the answer, the severity and the key plan, the two pictures, the reason. */');
    expect(css).not.toContain('#');
    expect(css).not.toMatch(/^\s*\.(strip|sev)\b/m);
  });

  it('holds the laptop query exactly', () => {
    expect(css).toContain('@media (min-width: 960px), (orientation: landscape) and (max-height: 540px) {');
  });
});

describe('the still pages', () => {
  it('writes them', () => {
    const css = ['web/src/styles/system.css', 'web/src/ui/draw/draw.css', 'web/src/ui/draw/keyplan.css', 'web/src/ui/draw/evidence.css', 'web/src/ui/result/marks.css', 'web/src/ui/result/s4.css'];
    for (const [name, n] of [['finding-sheet', 19], ['finding-cannot', 2]] as const) {
      const page = sheet(eight(), n);
      shotPage(name, page.replace('class="page s4"', 'class="page go s4"'), css);
      expect(page).toContain('page s4');
    }
  });
});
