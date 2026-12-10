import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { shotPage } from '../draw/testing/shot';
import { AnswerNamed } from './AnswerNamed';
import { PLANT, SAMPLE, decided } from './testing/checks';

vi.mock('../draw/useRunImage', () => ({ useRunImage: () => ({ state: 'ready', url: 'blob:picture' }) }));

const render = (node: ReactElement, lang: UiLanguage = 'en'): string => renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
const onChange = () => undefined;
const screen = (check = SAMPLE.right, lang: UiLanguage = 'en', withChange = true) =>
  render(h(AnswerNamed, { check, project: PLANT, ...(withChange ? { onChange } : {}) }), lang);

const SHEET_CSS = ['web/src/styles/system.css', 'web/src/ui/draw/hatch.css', 'web/src/ui/draw/floor.css', 'web/src/ui/unit/answer.css'];

/** The visible text of a screen: no sr elements, no aria-label, no title, no tags. */
function faceText(markup: string): string {
  return markup
    .replace(/<[^>]+class="sr"[^>]*>[\s\S]*?<\/[^>]+>/g, ' ')
    .replace(/<title>[\s\S]*?<\/title>/g, ' ')
    .replace(/\s+aria-label="[^"]*"/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ');
}
const count = (text: string, part: string) => text.split(part).length - 1;

describe('right unit, right place', () => {
  const m = screen(SAMPLE.right);
  it('starts the page, names the answer and the level', () => {
    expect(m.startsWith('<div class="page s7 s7-right">')).toBe(true);
    expect(count(m, '<h1')).toBe(1);
    expect(m).toContain('Right unit,');
    expect(m).toContain('right place');
    expect(m).not.toContain('class="pu');
    expect(m).toContain('Level: the unit is where it is planned');
  });
  it('draws the pad drawing with the unit on its pad', () => {
    expect(m).toMatch(/class="fsheet keep[ "]/);
    expect(count(m, 'fs-pad is-hot')).toBe(1);
    expect(count(m, 'class="fs-unit')).toBe(1);
  });
  it('sets the comparison before the rows, the keys Not right then Confirm, and the Details row', () => {
    expect(m.indexOf('class="pv"')).toBeGreaterThan(-1);
    expect(m.indexOf('class="pv"')).toBeLessThan(m.indexOf('class="rows u-rows"'));
    const keys = m.slice(m.indexOf('<footer class="tb">'));
    expect(keys).toMatch(/<button[^>]*class="key"[^>]*><span>Not right<\/span><\/button><button[^>]*class="key key--ink"[^>]*><span>Confirm<\/span><\/button>/);
    expect(m).toContain('class="u-details"');
  });
  it('says the keys in Hindi', () => {
    const hi = screen(SAMPLE.right, 'hi');
    expect(hi).toMatch(/<span>सही नहीं<\/span><\/button><button[^>]*class="key key--ink"[^>]*><span>पुष्टि करें<\/span>/);
  });
  it('writes the still page to look at', () => {
    shotPage('right', m, SHEET_CSS);
  });
});

describe('right model, planned elsewhere', () => {
  const m = screen(SAMPLE.elsewhere);
  it('puts the red pen on the second line only', () => {
    expect(m).toContain('s7-elsewhere');
    expect(count(m, 'class="pu')).toBe(1);
    expect(m).toMatch(/<span class="l">right model,<\/span> <span class="l"><span class="pu">planned elsewhere<\/span><\/span>/i);
    expect(m).toContain('Level: the unit is not where it is planned');
  });
  it('draws the unit away from its planned pad with the sheet and pad it belongs on', () => {
    expect(m).toContain('fs-unit is-away');
    expect(m).toContain('P-2 / F4');
  });
  it('sets the rows before the comparison, the keys False alarm then Confirm', () => {
    expect(m.indexOf('class="rows u-rows"')).toBeGreaterThan(-1);
    expect(m.indexOf('class="rows u-rows"')).toBeLessThan(m.indexOf('class="pv"'));
    const keys = m.slice(m.indexOf('<footer class="tb">'));
    expect(keys).toMatch(/<span>False alarm<\/span><\/button><button[^>]*class="key key--ink"[^>]*><span>Confirm<\/span>/);
  });
  it('says the answer in Hindi as the product does', () => {
    const hi = screen(SAMPLE.elsewhere, 'hi');
    expect(hi).toContain('सही मॉडल,');
    expect(hi).toMatch(/class="pu">प्लान में दूसरी जगह</);
    expect(hi).toMatch(/<span>ग़लत चेतावनी<\/span><\/button><button[^>]*class="key key--ink"[^>]*><span>पुष्टि करें<\/span>/);
  });
  it('writes the still page to look at', () => {
    shotPage('elsewhere', m, SHEET_CSS);
    shotPage('elsewhere-hi', screen(SAMPLE.elsewhere, 'hi'), SHEET_CSS, { lang: 'hi' });
  });
});

describe('nothing about the inside, no sentence on the face', () => {
  for (const [name, check] of [['right', SAMPLE.right], ['elsewhere', SAMPLE.elsewhere]] as const) {
    it(`${name}: no sentence, no process word, no model, no rupee`, () => {
      const text = faceText(screen(check));
      expect(text).not.toMatch(/\.\s/);
      for (const bad of ['Plate read by', 'Compared in code', 'Placed by', 'Needed by', 'Proposed for', 'as planned', 'gemini', '₹', 'Either can be undone', 'Nothing is sent']) {
        expect(text).not.toContain(bad);
      }
      for (const once of ['Not right', 'False alarm', 'Confirm', 'Details']) expect(count(text, once)).toBeLessThanOrEqual(1);
    });
  }
});

describe('after Confirm', () => {
  it('holds the stamp and the keys Undo and Send on WhatsApp', () => {
    const m = screen(decided(SAMPLE.elsewhere, 'confirmed'));
    expect(m).toMatch(/class="stamp a-set"[^>]*>Confirmed</);
    expect(m).toMatch(/<span>Undo<\/span><\/button><button[^>]*class="key key--ink"[^>]*><span>Send on WhatsApp<\/span>/);
    expect(m.indexOf('class="stamp')).toBeLessThan(m.indexOf('<footer class="tb">'));
  });
});

describe('a record that lacks a fact stops the page', () => {
  it('throws an error that says which fact is missing', () => {
    const { unitRecords: _gone, ...rest } = SAMPLE.right;
    expect(() => screen(rest)).toThrow(/order line of the unit/);
  });
});
