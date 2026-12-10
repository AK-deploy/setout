import { existsSync, readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { LanguageBlock, S0_GO_MS, S0_HOLD_MS, blockBox, s0Step } from './LanguageBlock';

function render(lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: h(LanguageBlock, { onDone: () => undefined }) }));
}

const CSS_PATH = 'web/src/styles/system.css';
const css = existsSync(CSS_PATH) ? readFileSync(CSS_PATH, 'utf8') : '';

describe('the two words', () => {
  it('stand in their own script and language, equal', () => {
    const markup = render();
    expect(markup.startsWith('<div class="s0-veil"></div><div ')).toBe(true);
    const tag = markup.slice('<div class="s0-veil"></div>'.length, markup.indexOf('>', '<div class="s0-veil"></div>'.length) + 1);
    expect(tag).toContain('class="s0-block"');
    expect(tag).toContain('role="dialog"');
    expect(tag).toContain('aria-modal="true"');
    expect(tag).toContain('aria-label="Language, भाषा"');
    expect(tag).toContain('tabindex="-1"');
    const buttons = markup.split('<button ').slice(1);
    expect(buttons).toHaveLength(2);
    expect(buttons[0]).toContain('type="button"');
    expect(buttons[0]).toContain('class="key"');
    expect(buttons[0]).toContain('lang="en"');
    expect(buttons[0]).toContain('<span>English</span>');
    expect(buttons[1]).toContain('type="button"');
    expect(buttons[1]).toContain('class="key"');
    expect(buttons[1]).toContain('lang="hi"');
    expect(buttons[1]).toContain('<span>हिन्दी</span>');
    for (const button of buttons) {
      expect(button.split('pg pg-tick')).toHaveLength(2);
      expect(button).toContain('aria-hidden="true"');
      expect(button).not.toContain('tabindex');
      expect(button).not.toContain('autofocus');
    }
  });

  it('nothing is chosen before a press', () => {
    const markup = render('en');
    for (const part of ['is-on', 'aria-current', 'aria-pressed', 'is-gone']) expect(markup).not.toContain(part);
    expect(render('hi')).toBe(markup);
  });

  it('no sentence and no third word', () => {
    expect(render().replace(/<[^>]*>/g, '')).toBe('Englishहिन्दी');
  });
});

describe('the arrow keys', () => {
  it('move between the two words', () => {
    expect(s0Step(-1, 2, 'ArrowRight')).toBe(0);
    expect(s0Step(-1, 2, 'ArrowLeft')).toBe(1);
    expect(s0Step(0, 2, 'ArrowRight')).toBe(1);
    expect(s0Step(1, 2, 'ArrowRight')).toBe(0);
    expect(s0Step(0, 2, 'ArrowLeft')).toBe(1);
    expect(s0Step(0, 2, 'Tab')).toBeUndefined();
    expect(s0Step(0, 2, 'Enter')).toBeUndefined();
    expect(s0Step(0, 2, 'ArrowDown')).toBeUndefined();
  });
});

describe('the place', () => {
  it("on a laptop it stands in the title block's box", () => {
    expect(blockBox({ left: 828, top: 572, width: 420, height: 120 }, true)).toEqual({ left: '828px', top: '572px', width: '420px', height: '120px', right: 'auto', bottom: 'auto' });
    expect(blockBox(null, true)).toEqual({});
    expect(blockBox({ left: 0, top: 0, width: 0, height: 0 }, true)).toEqual({});
    expect(blockBox({ left: 0, top: 680, width: 360, height: 120 }, false)).toEqual({});
  });
});

describe('the sequence', () => {
  it("the times are the design's one sequence", () => {
    expect(S0_HOLD_MS).toBe(260);
    expect(S0_GO_MS).toBe(560);
    expect(S0_GO_MS - S0_HOLD_MS).toBeGreaterThanOrEqual(240);
  });

  it.skipIf(!css.includes('.s0-block'))('the stylesheet drops the block and shows the title block under it', () => {
    expect(css).toContain('.s0-block.is-gone { transform: translateY(100%); }');
    const rule = css.slice(css.indexOf('.s0-block {'));
    expect(rule.slice(0, rule.indexOf('}'))).toContain('transition: transform var(--t-mark) var(--ease)');
    expect(css).toContain('.has-s0.s0-set .tb { visibility: visible; }');
    expect(css).toMatch(/\.s0-block:focus[^{]*\{\s*outline: 0;\s*box-shadow: none;\s*\}/);
  });

  it('the press changes the language at once, and the block gives the focus to itself', () => {
    const source = readFileSync('web/src/ui/kit/LanguageBlock.tsx', 'utf8');
    const pick = source.slice(source.indexOf('function pick('));
    expect(pick.indexOf('setLang(code)')).toBeGreaterThan(-1);
    expect(pick.indexOf('setLang(code)')).toBeLessThan(pick.indexOf('setTimeout'));
    expect(pick).toMatch(/setTimeout\(\(\) => props\.onDone\(\), S0_GO_MS\)/);
    expect(source).toContain('blockRef.current?.focus({ preventScroll: true })');
    expect(source).not.toContain('phoneLanguage');
    expect(source).not.toContain('button[lang=');
  });
});
