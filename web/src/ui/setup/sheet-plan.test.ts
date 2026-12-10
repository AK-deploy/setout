import { type ReactNode, createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AnchorPlacement } from '../../../../shared/api';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { shotPage } from '../draw/testing/shot';
import { SheetPlan } from './SheetPlan';
import { SheetSchedule, SheetWhere } from './SheetSchedule';

const baysX = [3600, 4200, 3600];
const baysZ = [4000, 4500];
const anchors: AnchorPlacement[] = [
  { node: 'C1', face: 'south', height: 1.3 },
  { node: 'C4', face: 'south', height: 1.3 },
  { node: 'A2', face: 'east', height: 1.45 },
];

const render = (node: ReactNode, lang: UiLanguage = 'en'): string => renderToStaticMarkup(createElement(LanguageProvider, { initial: lang, children: node }));
const plan = (lang: UiLanguage = 'en', list: readonly AnchorPlacement[] = anchors): string => render(createElement(SheetPlan, { baysX, baysZ, anchors: list, onToggle: () => undefined }), lang);
const schedule = (list: readonly AnchorPlacement[] = anchors, lang: UiLanguage = 'en'): string => render(createElement(SheetSchedule, { anchors: list, onChange: () => undefined }), lang);
const where = (anchor: AnchorPlacement): string => render(createElement(SheetWhere, { anchor, onChange: () => undefined }));
const tagsOf = (html: string, tag: string): string[] => html.match(new RegExp(`<${tag}[^>]*>`, 'g')) ?? [];
const colb = (html: string, ref: string): string => tagsOf(html, 'button').find((b) => b.includes(`id="col-${ref}"`)) ?? '';

describe('SheetPlan', () => {
  it('twelve columns to press, three of them pressed', () => {
    const html = plan();
    const all = tagsOf(html, 'button');
    expect(all).toHaveLength(12);
    for (const b of all) {
      expect(b).toContain('type="button"');
      expect(b).toMatch(/class="colb"/);
    }
    for (const z of ['A', 'B', 'C']) for (const n of [1, 2, 3, 4]) expect(colb(html, `${z}${n}`)).not.toBe('');
    const pressed = all.filter((b) => b.includes('aria-pressed="true"'));
    expect(pressed).toHaveLength(3);
    for (const ref of ['C1', 'C4', 'A2']) expect(colb(html, ref)).toContain('aria-pressed="true"');
    expect(colb(html, 'C1')).toContain('aria-label="Column C1, QR sheet P1, press to remove"');
    expect(colb(html, 'A2')).toContain('aria-label="Column A2, QR sheet P3, press to remove"');
    expect(colb(html, 'B2')).toContain('aria-label="Column B2, press to place a QR sheet"');
    expect(colb(html, 'B2')).toContain('aria-pressed="false"');
    expect(html.match(/class="ct"/g)).toHaveLength(3);
    for (const p of ['P1', 'P2', 'P3']) expect(html).toMatch(new RegExp(`class="ct"[^>]*>${p}<`));
  });

  it('the bay figures are lettered, not fields', () => {
    const html = plan();
    const inputs = tagsOf(html, 'input');
    expect(inputs).toHaveLength(5);
    for (const i of inputs) {
      expect(i).toMatch(/class="figf/);
      expect(i).toMatch(/readonly/i);
      expect(i).toContain('tabindex="-1"');
    }
    ['3600', '4200', '3600', '4000', '4500'].forEach((v, k) => expect(inputs[k]).toContain(`value="${v}"`));
    expect(html).not.toContain('bayb');
  });

  it('the title and Hindi', () => {
    expect(plan()).toContain('<h2 class="t-title">Plan</h2>');
    const hi = plan('hi');
    expect(hi).toContain('कॉलम C1, QR शीट P1, हटाने के लिए दबाएँ');
    expect(hi).toContain('कॉलम B2, QR शीट लगाने के लिए दबाएँ');
  });
});

describe('SheetSchedule', () => {
  it('a tag and the column it stands on', () => {
    const html = schedule();
    expect(html).toContain('<ul class="rows sched" aria-label="QR sheets">');
    expect(html.match(/class="fold"/g)).toHaveLength(3);
    const heads = tagsOf(html, 'button').filter((b) => b.includes('fold-head'));
    expect(heads).toHaveLength(3);
    for (const h of heads) expect(h).toContain('aria-expanded="false"');
    ['P1', 'P2', 'P3'].forEach((p) => expect(html).toMatch(new RegExp(`class="tag"[^>]*>${p}<`)));
    for (const ref of ['C1', 'C4', 'A2']) expect(html).toContain(`<span class="fig" role="img" aria-label="on column ${ref}">${ref}</span>`);
    expect(html).not.toContain('<select');
    expect(schedule(anchors, 'hi')).toContain('aria-label="कॉलम C1 पर"');
  });

  it('no sheet, no schedule', () => {
    expect(schedule([])).toBe('');
  });

  it("a sheet's face and height", () => {
    const html = where(anchors[2] as AnchorPlacement);
    expect(html.match(/<select class="fld"/g)).toHaveLength(2);
    expect(html).toContain('Face');
    expect(html).toContain('Height');
    for (const f of ['Front face', 'Left face', 'Right face', 'Rear face']) expect(html).toContain(f);
    expect(html).toMatch(/<option value="east" selected="">Right face<\/option>/);
    const heights = (html.match(/<option value="[\d.]+"[^>]*>[\d.]+ m<\/option>/g) ?? []).map((o) => o.replace(/<[^>]*>/g, ''));
    expect(heights).toEqual(['1.45 m', '1.0 m', '1.3 m', '1.6 m']);
    const own = (html.match(/<option value="[\d.]+"[^>]*>[\d.]+ m<\/option>/g) ?? []).length;
    expect(own).toBe(4);
    const c1 = where(anchors[0] as AnchorPlacement);
    expect((c1.match(/<option value="[\d.]+"[^>]*>[\d.]+ m<\/option>/g) ?? []).length).toBe(3);
  });

  it('eight sheets', () => {
    const eight: AnchorPlacement[] = ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', 'B3', 'B4'].map((node) => ({ node, face: 'south', height: 1.3 }));
    const html = schedule(eight);
    expect(html.match(/class="notice"/g)).toHaveLength(1);
    expect(html).toContain('Eight sheets is the most a project can have.');
    expect(schedule(anchors)).not.toContain('class="notice"');
  });

  it('looking', () => {
    const markup = `<div class="s8 is-step2 page go">${plan()}${schedule()}</div>`;
    shotPage('sheet-plan', markup, ['web/src/styles/system.css', 'web/src/ui/draw/hatch.css', 'web/src/ui/draw/figures.css', 'web/src/ui/setup/new-project.css']);
    expect(markup).toContain('sched');
  });
});
