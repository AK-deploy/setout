import { readFileSync } from 'node:fs';
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { assess } from '../../../../shared/severity';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { Design } from '../Design';
import { sampleFindings } from './sample';

function render(node: ReactElement, initial: UiLanguage): string {
  return renderToStaticMarkup(createElement(LanguageProvider, { initial, children: node }));
}

const page = (lang: UiLanguage): string => render(createElement(Design), lang);
const text = (markup: string): string => markup.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const outsideDefs = (markup: string): string => markup.replace(/<svg class="hatch-defs"[\s\S]*?<\/svg>/, '');
const keys = (markup: string): string[] => [...markup.matchAll(/<(a|button)[^>]*class="key[^"]*"[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => m[2] ?? '');
const count = (markup: string, needle: string): number => markup.split(needle).length - 1;
const words = (s: string): number => (s.trim() === '' ? 0 : s.trim().split(/\s+/).length);
const openingTags = (markup: string, name: string): string[] => [...markup.matchAll(new RegExp(`<${name}(?=[\\s>])[^>]*>`, 'g'))].map((m) => m[0]);

const EN = page('en');
const HI = page('hi');

describe('the parts page', () => {
  it('imports only the kit', () => {
    const source = readFileSync(new URL('../Design.tsx', import.meta.url), 'utf8');
    const paths = [...source.matchAll(/(?:from|import)\s+'([^']+)'/g)].map((m) => m[1]);
    expect(paths).toEqual(['react', '../lib/i18n', './kit', './setup/parts.css', '../../../shared/brand']);
  });

  it('shows every shared part, in both languages', () => {
    const classes = [
      'class="page pt"', 'class="frame sheet"', '<footer class="tb">', 'class="key"', 'class="key key--ink"', 'aria-disabled="true"', 'class="kw"',
      'key key--tool', 'key key--sq', 'class="cut"', 'class="cut cut--fig"', 'class="staff"', 'class="fld"', 'class="figf"', 'figf is-unsure', 'figf is-wrong',
      'plate plate--nb', 'plate plate--cj', 'plate plate--ok', 'plate plate--nb plate--l', 'class="tag"', 'class="bub"', '<dl class="rows">', '<ul class="rows">',
      'class="fold"', 'class="cells"', 'class="chars"', 'class="cmp"', 'class="stamp a-set"', 'vial vial--centre', 'vial vial--off', 'vial vial--none',
      'class="vbody"', 'class="conf"', 'class="mk-scale"', 'class="state"', 'class="notice"',
    ];
    for (const c of classes) {
      expect(EN, c).toContain(c);
      expect(count(HI, c), c).toBe(count(EN, c));
    }
    expect(count(EN, 'class="vbody"')).toBe(3);
    const grid = EN.slice(EN.indexOf('class="pt-pg"'));
    expect(count(grid.slice(0, grid.indexOf('</section>')), 'class="pg pg-')).toBe(37);
    for (const w of ['पुष्टि करें', 'कैमरा शुरू करें', 'वर्चुअल साइट', 'सब']) expect(HI).toContain(w);
  });

  it('rule 6.2, one heading', () => {
    for (const markup of [EN, HI]) expect(markup.match(/<h1/g)).toHaveLength(1);
    expect(EN).toContain('<h1 class="sr">Parts</h1>');
    for (const m of EN.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)) expect(words(text(m[1] ?? '')), m[1]).toBeLessThanOrEqual(2);
  });

  it('rule 6.3 and 6.4, a key says one to three words and no sentence', () => {
    for (const markup of [EN, HI]) {
      const all = keys(markup);
      expect(all.length).toBeGreaterThan(6);
      for (const inner of all) {
        const said = text(inner);
        expect(words(said), said).toBeLessThanOrEqual(3);
        expect(said, said).not.toMatch(/[.।?!]$/);
      }
    }
  });

  it('rule 6.6, nothing about the inside', () => {
    for (const markup of [EN, HI]) {
      const said = text(markup);
      expect(said).not.toMatch(/gemini|claude|gpt|opus|seconds|tokens|calls|two looks|saw:|rule table|calibrat|focal|upload/i);
      expect(said).not.toContain('₹');
      expect(said).not.toMatch(/\b0\.\d\d\b/);
    }
  });

  it('rule 6.9, both languages', () => {
    const devanagari = /[ऀ-ॿ]/;
    for (const w of ['पुष्टि करें', 'कैमरा शुरू करें', 'वर्चुअल साइट', 'सब', 'पुष्टि हुई', 'रोकें']) expect(HI).toContain(w);
    for (const inner of keys(HI)) {
      const said = text(inner);
      if (said !== '' && !/^\d+$/.test(said)) expect(said, said).toMatch(devanagari);
    }
    const cut = HI.slice(HI.indexOf('class="cut"'));
    expect(text(cut.slice(0, cut.indexOf('</div>')))).toMatch(devanagari);
    expect(HI).toMatch(/<span class="fl al">सब<\/span>/);
    expect(HI).toMatch(/<p class="stamp a-set"[^>]*>पुष्टि हुई<\/p>/);
    for (const same of ['+6.450', 'CH-01', 'P-1', '>19<', '1:50', 'M25']) {
      expect(EN, same).toContain(same);
      expect(HI, same).toContain(same);
    }
  });

  it('rule 6.10, every picture is named or hidden, and no bare element carries a name', () => {
    for (const markup of [EN, HI]) {
      for (const tag of openingTags(markup, 'svg')) {
        if (tag.includes('aria-hidden="true"')) continue;
        expect(tag, tag).toContain('role="img"');
        expect(tag, tag).toMatch(/aria-label="[^"]+"/);
      }
      for (const name of ['span', 'p', 'div', 'i', 'b', 'li', 'dl', 'dd', 'dt']) {
        for (const tag of openingTags(markup, name)) {
          if (tag.includes('aria-label=')) expect(tag, tag).toContain('role=');
        }
      }
    }
    const names = (whole: string): string[] => {
      const markup = whole.slice(0, whole.indexOf('class="pt-pg"'));
      return [
      ...[...markup.matchAll(/<svg class="vial[^"]*"[^>]*aria-label="([^"]+)"/g)].map((m) => m[1] ?? ''),
      ...[...markup.matchAll(/<svg class="conf"[^>]*aria-label="([^"]+)"/g)].map((m) => m[1] ?? ''),
      ...[...markup.matchAll(/<svg class="pg pg-(?:tick|cross)"[^>]*aria-label="([^"]+)"/g)].map((m) => m[1] ?? ''),
      ];
    };
    const en = names(EN);
    const hi = names(HI);
    expect(en).toHaveLength(6);
    expect(hi).toHaveLength(6);
    en.forEach((n, i) => expect(n).not.toBe(hi[i]));
  });

  it('rule 6.12, the parts write no colour and no inline paint', () => {
    for (const markup of [EN, HI]) {
      const body = outsideDefs(markup);
      expect(body).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(body).not.toContain('fill="');
      expect(body).not.toContain('stroke="');
      for (const m of body.matchAll(/style="([^"]*)"/g)) expect(['--d:0ms', '--bx:-23px']).toContain(m[1]);
    }
  });

  it('lets the rule table speak for itself', () => {
    for (const f of sampleFindings()) {
      const { why, reference } = assess(f.kind, f.status);
      expect(f.why).toBe(why);
      expect(f.reference).toBe(reference);
    }
  });
});
