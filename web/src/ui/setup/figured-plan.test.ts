import { type ReactNode, createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { shotPage } from '../draw/testing/shot';
import { FiguredPlan, type FiguredPlanProps, bayMm } from './FiguredPlan';

const props = (over: Partial<FiguredPlanProps> = {}): FiguredPlanProps => ({
  baysX: ['3600', '4200', '3600'],
  baysZ: ['4000', '4500'],
  boxed: new Set(),
  onFigure: () => undefined,
  onAdd: () => undefined,
  onRemove: () => undefined,
  onTouch: () => undefined,
  ...over,
});

const render = (node: ReactNode, lang: UiLanguage = 'en'): string => renderToStaticMarkup(createElement(LanguageProvider, { initial: lang, children: node }));
const plan = (over: Partial<FiguredPlanProps> = {}, lang: UiLanguage = 'en'): string => render(createElement(FiguredPlan, props(over)), lang);
const inputs = (html: string): string[] => html.match(/<input[^>]*>/g) ?? [];
const inputOf = (html: string, id: string): string => inputs(html).find((i) => i.includes(`id="${id}"`)) ?? '';
const buttons = (html: string): string[] => html.match(/<button[^>]*>/g) ?? [];

describe('FiguredPlan', () => {
  it('a figure field on every bay, named by its bay', () => {
    const html = plan();
    const all = inputs(html);
    expect(all).toHaveLength(5);
    for (const i of all) expect(i).toMatch(/class="figf/);
    const want: [string, string, string][] = [
      ['f-baysX-0', '3600', 'Bay 1 to 2'],
      ['f-baysX-1', '4200', 'Bay 2 to 3'],
      ['f-baysX-2', '3600', 'Bay 3 to 4'],
      ['f-baysZ-0', '4000', 'Bay A to B'],
      ['f-baysZ-1', '4500', 'Bay B to C'],
    ];
    for (const [id, value, name] of want) {
      const i = inputOf(html, id);
      expect(i).toContain(`value="${value}"`);
      expect(i).toContain(`aria-label="${name}"`);
      expect(i).toMatch(/style="[^"]*left:[\d.]+%/);
      expect(i).toMatch(/style="[^"]*top:[\d.]+%/);
    }
    for (const id of ['f-baysX-0', 'f-baysX-1', 'f-baysX-2']) expect(inputOf(html, id)).toContain('class="figf top"');
    for (const id of ['f-baysZ-0', 'f-baysZ-1']) expect(inputOf(html, id)).not.toContain('top"');
    expect(html).toContain('class="dwg"');
    expect(html).toContain('aria-hidden="true"');
  });

  it('the steppers are buttons named by what they do', () => {
    const html = plan();
    const all = buttons(html);
    expect(all).toHaveLength(4);
    for (const b of all) expect(b).toContain('type="button"');
    for (const name of ['Add a bay, grid 1 to 4', 'Remove bay 3 to 4', 'Add a bay, grid A to C', 'Remove bay B to C']) expect(all.some((b) => b.includes(`aria-label="${name}"`))).toBe(true);
    expect(all.filter((b) => b.includes('b-add'))).toHaveLength(2);
    expect(all.filter((b) => b.includes('b-rm'))).toHaveLength(2);
    expect(all.every((b) => /class="bayb b-(add|rm)"/.test(b))).toBe(true);
    const one = plan({ baysX: ['3600'] });
    expect(one).not.toContain('Remove bay 1 to 2');
  });

  it('a bay not written yet is an empty box, never a made-up width', () => {
    const html = plan({ baysX: ['3600', ''] });
    const i = inputOf(html, 'f-baysX-1');
    expect(i).toContain('value=""');
    expect(i).not.toContain('is-wrong');
    expect(i).not.toContain('is-unsure');
    expect(bayMm('')).toBeUndefined();
    expect(bayMm('900')).toBeUndefined();
    expect(bayMm('3600')).toBe(3600);
  });

  it('a figure the reader was unsure of stands in the red box with the query mark', () => {
    const html = plan({ boxed: new Set(['f-baysZ-1']) });
    const i = inputOf(html, 'f-baysZ-1');
    expect(i).toContain('is-unsure');
    expect(i).toContain('aria-describedby="np-chk"');
    expect(html.match(/class="uq"/g)).toHaveLength(1);
    expect(html).toMatch(/class="uq"[^>]*aria-hidden="true"[^>]*><svg class="pg pg-query"/);
    expect(inputs(html).filter((x) => x.includes('is-unsure'))).toHaveLength(1);
  });

  it('a figure that cannot be right is struck', () => {
    const html = plan({ baysZ: ['4000', '900'], boxed: new Set(['f-baysZ-1']) });
    const i = inputOf(html, 'f-baysZ-1');
    expect(i).toContain('is-wrong');
    expect(i).toContain('aria-invalid="true"');
    expect(i).not.toContain('is-unsure');
    expect(html).not.toContain('class="uq"');
  });

  it('the reading line', () => {
    const waiting = plan({ waiting: true });
    expect(waiting).toContain('class="scan scan--wait"');
    const reveal = plan({ reveal: true });
    expect(reveal).toContain('class="scan"');
    expect(reveal).not.toContain('scan--wait');
    for (const i of inputs(reveal)) expect(i).toContain('a-appear');
    expect(inputOf(reveal, 'f-baysX-0')).toContain('--d:250ms');
    expect(inputOf(reveal, 'f-baysX-2')).toContain('--d:390ms');
    const still = plan();
    expect(still).not.toContain('scan');
    expect(still).not.toContain('a-appear');
  });

  it('what stands under the drawing', () => {
    const html = plan({ below: createElement('p', { className: 'x' }, 'B') });
    const at = html.indexOf('<p class="x">B</p>');
    expect(at).toBeGreaterThan(html.indexOf('class="dwg"'));
    expect(at).toBeGreaterThan(html.lastIndexOf('</button>'));
    expect(at).toBeLessThan(html.indexOf('class="vt"'));
  });

  it('the title, in both languages', () => {
    const en = plan();
    expect(en).toContain('<h2 class="t-title">Plan</h2>');
    const text = en
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    // the title, and the grid's own lettering: 1 2 3 4 A B C
    expect(text.replace('Plan', '').replace(/[1-4A-C\s]/g, '')).toBe('');
    expect(text).toContain('Plan');
    const hi = plan({}, 'hi');
    expect(hi).toContain('<h2 class="t-title">प्लान</h2>');
    expect(hi).toContain('aria-label="बे 1 से 2"');
    expect(hi).toContain('aria-label="बे जोड़ें, ग्रिड 1 से 4"');
  });

  it('looks', () => {
    const css = ['web/src/styles/system.css', 'web/src/ui/draw/hatch.css', 'web/src/ui/draw/figures.css', 'web/src/ui/setup/new-project.css'];
    const one = plan();
    const two = plan({ boxed: new Set(['f-baysZ-1']) });
    shotPage('figured-plan', `<div class="s8 page go">${one}</div><div class="s8 page go">${two}</div>`, css);
    expect(one).toContain('class="dw dw-plan"');
  });
});
