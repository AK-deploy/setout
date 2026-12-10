import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { FloorStaff } from './FloorStaff';

function render(node: ReactElement, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

const LEVELS = [0.45, 3.45, 6.45, 9.45];

function staff(lang: UiLanguage, value: number | 'all' = 'all', floors: number[] = [0, 1, 2]): string {
  return render(h(FloorStaff, { floors, levels: LEVELS, value, onChange: () => undefined }), lang);
}

/** The opening tags of the radio cells, in order. */
function cells(markup: string): string[] {
  return markup.match(/<button\b[^>]*role="radio"[^>]*>/g) ?? [];
}

function attr(tag: string, name: string): string {
  return new RegExp(`${name}="([^"]*)"`).exec(tag)?.[1] ?? '';
}

function marks(markup: string): string[] {
  return [...markup.matchAll(/<span class="fl[^"]*">([^<]*)<\/span>/g)].map((m) => m[1] ?? '');
}

function levels(markup: string): string[] {
  return [...markup.matchAll(/<span class="lv">([^<]*)<\/span>/g)].map((m) => m[1] ?? '');
}

describe('FloorStaff', () => {
  it('floors top to bottom, each with its level, then All', () => {
    const markup = staff('en');
    expect(markup.match(/role="radiogroup"/g)).toHaveLength(1);
    expect(markup).toMatch(/<div class="staff lvl"[^>]*role="radiogroup"[^>]*aria-label="Floor"|<div class="staff lvl"[^>]*aria-label="Floor"[^>]*role="radiogroup"/);
    const tags = cells(markup);
    expect(tags.map((c) => attr(c, 'data-v'))).toEqual(['2', '1', '0', 'all']);
    expect(tags.map((c) => attr(c, 'aria-label'))).toEqual(['Second floor, level +6.450', 'First floor, level +3.450', 'Ground floor, level +0.450', 'All floors']);
    expect(marks(markup)).toEqual(['2', '1', 'G', 'All']);
    expect(levels(markup)).toEqual(['+6.450', '+3.450', '+0.450']);
    expect(tags.map((c) => attr(c, 'aria-checked'))).toEqual(['false', 'false', 'false', 'true']);
    expect(tags.map((c) => attr(c, 'tabindex'))).toEqual(['-1', '-1', '-1', '0']);
  });

  it('in Hindi', () => {
    const markup = staff('hi');
    expect(markup).toContain('aria-label="मंज़िल"');
    expect(cells(markup).map((c) => attr(c, 'aria-label'))).toEqual(['दूसरी मंज़िल, लेवल +6.450', 'पहली मंज़िल, लेवल +3.450', 'भूतल, लेवल +0.450', 'सभी मंज़िलें']);
    expect(marks(markup)).toEqual(['2', '1', 'G', 'सब']);
    expect(levels(markup)).toEqual(['+6.450', '+3.450', '+0.450']);
  });

  it('the chosen floor, and no switch for one floor', () => {
    const tags = cells(staff('en', 1));
    expect(tags.map((c) => attr(c, 'aria-checked'))).toEqual(['false', 'true', 'false', 'false']);
    expect(attr(tags[1] ?? '', 'data-v')).toBe('1');
    expect(staff('en', 0, [0])).toBe('');
  });
});
