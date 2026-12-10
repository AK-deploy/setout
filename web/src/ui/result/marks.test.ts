/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { STATUS_LABEL, type FindingStatus } from '../../../../shared/findings';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { shotPage } from '../draw/testing/shot';
import { STATUS_HI } from '../status-words';
import { cloudPath } from './cloud';
import { resultOf } from './model';
import { plateKind, PlateStrip, stripItems, stripScroll } from './PlateStrip';
import { Severity } from './Severity';
import { eight, finding, run } from './testing';

const render = (node: ReactNode, lang: UiLanguage = 'en') => renderToStaticMarkup(createElement(LanguageProvider, { initial: lang, children: node }));
const statusText = (lang: UiLanguage) => (s: FindingStatus) => (lang === 'hi' ? STATUS_HI[s] : STATUS_LABEL[s]);
const need = () => resultOf(run(eight())).need;
const itemsOf = (lang: UiLanguage = 'en') => stripItems(need(), lang, statusText(lang));
const to = (n: number) => `/checks/x?n=${n}`;
const strip = (current: number | undefined, lang: UiLanguage = 'en') =>
  render(createElement(PlateStrip, { items: itemsOf(lang), current, to }), lang);
const arcs = (d: string) => [...d.matchAll(/a([\d.]+) ([\d.]+) 0 0 1 (-?[\d.]+) (-?[\d.]+)/g)].map((m) => ({ dx: Number(m[3]), dy: Number(m[4]) }));

describe('cloudPath', () => {
  it('draws 16 scallops round a 66 by 36 box and closes', () => {
    const d = cloudPath(66, 36);
    expect(d.startsWith('M0 0a')).toBe(true);
    expect(d.endsWith('Z')).toBe(true);
    const a = arcs(d);
    expect(a).toHaveLength(16);
    const sum = (xs: { dx: number }[]) => xs.reduce((s, x) => s + x.dx, 0);
    expect(Math.abs(sum(a.slice(0, 5)) - 66)).toBeLessThan(0.5);
    expect(Math.abs(sum(a.slice(8, 13)) + 66)).toBeLessThan(0.5);
  });
  it('is the same twice and grows with the box', () => {
    expect(cloudPath(66, 36)).toBe(cloudPath(66, 36));
    expect(arcs(cloudPath(120, 40)).length).toBeGreaterThan(arcs(cloudPath(66, 36)).length);
  });
});

describe('Severity', () => {
  it('draws Serious in a cloud', () => {
    const m = render(createElement(Severity, { level: 'high' }));
    expect(m).toContain('<p class="sev sev--high">');
    expect(m.match(/<svg class="cl"/g)).toHaveLength(1);
    expect(m).toContain('aria-hidden="true"');
    expect(m).toContain(`d="${cloudPath(66, 36)}"`);
    expect(m).toContain('<span class="t-title">Serious</span>');
    expect(m).toContain('<span class="sr">severity</span>');
  });
  it('underlines Moderate and Minor', () => {
    const med = render(createElement(Severity, { level: 'medium' }));
    expect(med).toContain('class="sev sev--med"');
    expect(med).toContain('Moderate');
    expect(med).not.toContain('<svg');
    const low = render(createElement(Severity, { level: 'low' }));
    expect(low).toContain('class="sev sev--low"');
    expect(low).toContain('Minor');
    expect(low).not.toContain('<svg');
  });
  it('says it in Hindi', () => {
    expect(render(createElement(Severity, { level: 'high' }), 'hi')).toContain('गंभीर');
    expect(render(createElement(Severity, { level: 'medium' }), 'hi')).toContain('मध्यम');
    expect(render(createElement(Severity, { level: 'low' }), 'hi')).toContain('मामूली');
    expect(render(createElement(Severity, { level: 'low' }), 'hi')).toContain('गंभीरता');
  });
  it('never says High, Medium, Low or a digit outside the drawing', () => {
    for (const level of ['high', 'medium', 'low'] as const) {
      for (const lang of ['en', 'hi'] as const) {
        const m = render(createElement(Severity, { level }), lang).replace(/<svg[\s\S]*?<\/svg>/g, '');
        expect(m).not.toMatch(/High|Medium|Low|\d/);
      }
    }
  });
});

describe('plateKind and stripItems', () => {
  it('kinds a plate by status', () => {
    expect(plateKind(finding(1, 'missing'))).toBe('nb');
    expect(plateKind(finding(1, 'shifted'))).toBe('nb');
    expect(plateKind(finding(1, 'different'))).toBe('nb');
    expect(plateKind(finding(1, 'cannot_judge'))).toBe('cj');
    expect(plateKind(finding(1, 'as_designed'))).toBe('ok');
    expect(plateKind(finding(1, 'not_assessed'))).toBe('ok');
  });
  it('lists the eight in review order and names them', () => {
    const items = itemsOf();
    expect(items.map((i) => i.n)).toEqual([19, 56, 68, 2, 5, 6, 7, 29]);
    expect(items[0]).toEqual({ n: 19, kind: 'nb', name: '19, Column B3, second floor, not built' });
    expect(itemsOf('hi')[0]!.name).toBe('19, कॉलम B3, दूसरी मंज़िल, नहीं बना');
  });
});

describe('PlateStrip', () => {
  it('is a named nav with one list of eight plates', () => {
    const m = strip(19);
    expect(m).toContain('<nav class="strip" aria-label="Findings">');
    expect(m.match(/<ol/g)).toHaveLength(1);
    expect(m.match(/<a /g)).toHaveLength(8);
    expect(m.match(/class="plate plate--nb/g)).toHaveLength(3);
    expect(m.match(/class="plate plate--cj/g)).toHaveLength(5);
    expect(strip(19, 'hi')).toContain('aria-label="नतीजे"');
    for (const i of itemsOf()) {
      expect(m).toContain(`aria-label="${i.name}"`);
      expect(m).toContain(`href="${to(i.n)}"`);
      expect(m).toContain(`>${i.n}</a>`);
    }
  });
  it('puts one rule between the groups', () => {
    const m = strip(19);
    expect(m.match(/<li class="gap" aria-hidden="true">/g)).toHaveLength(1);
    const gap = m.indexOf('<li class="gap"');
    expect(m.lastIndexOf('>68</a>', gap)).toBeGreaterThan(-1);
    expect(m.indexOf('>2</a>')).toBeGreaterThan(gap);
  });
  it('marks the open plate and no other', () => {
    const m = strip(19);
    expect(m).toContain('class="plate plate--nb plate--l is-cur"');
    expect(m.match(/aria-current="true"/g)).toHaveLength(1);
    expect(m.indexOf('aria-current')).toBeLessThan(m.indexOf('>19</a>'));
    expect(strip(999)).not.toContain('aria-current');
    expect(strip(undefined)).not.toContain('aria-current');
  });
  it('puts the break line after the list', () => {
    const m = strip(19);
    const brk = m.indexOf('<svg class="brk"');
    expect(brk).toBeGreaterThan(m.indexOf('</ol>'));
    expect(m.slice(brk)).toContain('aria-hidden="true"');
  });
});

describe('stripScroll', () => {
  const row = (open: number) => {
    let left = 8;
    return Array.from({ length: 8 }, (_, i) => {
      const width = i === open ? 56 : 48;
      const it = { left, width, gap: false };
      left += width + 8;
      return it;
    });
  };
  it('stays at the start when the open plate is first', () => {
    expect(stripScroll(row(0), 0, 240)).toBe(0);
  });
  it('starts on a whole plate and keeps the open one in the window', () => {
    const items = row(5);
    const x = stripScroll(items, 5, 240);
    expect(items.some((it) => it.left === x + 8)).toBe(true);
    expect(items[5]!.left).toBeGreaterThanOrEqual(x);
    expect(items[5]!.left + items[5]!.width).toBeLessThanOrEqual(x + 240);
  });
  it('never starts on a gap', () => {
    const items = row(5);
    items[3] = { ...items[3]!, gap: true };
    const x = stripScroll(items, 5, 240);
    const start = items.find((it) => it.left === x + 8);
    expect(start?.gap).toBe(false);
  });
});

describe('the sheet', () => {
  const css = readFileSync('web/src/ui/result/marks.css', 'utf8');
  it('keeps to the three weights and the five colours', () => {
    expect(css).not.toContain('#');
    expect(css).not.toContain('double');
    expect(css).not.toContain('5px solid');
    expect(css).not.toContain('opacity');
  });
  it('keeps a plate 48 px and the focused open plate at the heavy weight', () => {
    expect(css).toContain('.strip li a { min-width: 48px; width: auto; height: 48px; }');
    expect(css).toMatch(/\.strip li a\.is-cur:focus-visible \{ outline: var\(--w3\) solid var\(--ink\);/);
  });
  it('writes the still page', () => {
    const page = (n: number) => render(createElement(PlateStrip, { items: itemsOf(), current: n, to }));
    const sev = (l: 'high' | 'medium' | 'low') => render(createElement(Severity, { level: l }));
    shotPage(
      'marks',
      `<div class="page go s4">${page(19)}${page(2)}<div style="padding:12px 16px;display:grid;gap:12px;justify-items:start">${sev('high')}${sev('medium')}${sev('low')}</div></div>`,
      ['web/src/styles/system.css', 'web/src/ui/result/marks.css'],
    );
  });
});
