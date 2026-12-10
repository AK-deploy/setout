import { existsSync, readFileSync } from 'node:fs';
import { createElement as h, type KeyboardEvent, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { Cut } from './Cut';
import { radioKeys, radioStep } from './radio';
import { Staff } from './Staff';
import { Switch } from './Switch';

function render(node: ReactElement, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

/** The opening tag that carries `needle` (a class, an id or an attribute), whole. */
function tagWith(markup: string, needle: string): string {
  const at = markup.indexOf(needle);
  if (at < 0) return '';
  const start = markup.lastIndexOf('<', at);
  return markup.slice(start, markup.indexOf('>', at) + 1);
}

function keyEvent(key: string, cells: Array<{ focus: () => void }>) {
  const preventDefault = vi.fn();
  const event = { key, preventDefault, currentTarget: { querySelectorAll: () => cells } };
  return { event: event as unknown as KeyboardEvent<HTMLElement>, preventDefault };
}

describe('radio keys', () => {
  it('steps round a radio group', () => {
    expect(radioStep(0, 3, 'ArrowRight')).toBe(1);
    expect(radioStep(2, 3, 'ArrowDown')).toBe(0);
    expect(radioStep(0, 3, 'ArrowLeft')).toBe(2);
    expect(radioStep(1, 3, 'ArrowUp')).toBe(0);
    expect(radioStep(1, 3, 'Home')).toBe(0);
    expect(radioStep(1, 3, 'End')).toBe(2);
    expect(radioStep(1, 3, 'Enter')).toBeUndefined();
    expect(radioStep(1, 3, 'a')).toBeUndefined();
  });

  it('the keys choose and stop the page from scrolling', () => {
    const onChange = vi.fn();
    const [f0, f1, f2] = [vi.fn(), vi.fn(), vi.fn()];
    const cells = [{ focus: f0 }, { focus: f1 }, { focus: f2 }];
    const right = keyEvent('ArrowRight', cells);
    radioKeys(['a', 'b', 'c'], 'c', onChange)(right.event);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('a');
    expect(right.preventDefault).toHaveBeenCalledTimes(1);
    expect(f0).toHaveBeenCalledTimes(1);
    expect(f1).not.toHaveBeenCalled();
    const tab = keyEvent('Tab', cells);
    radioKeys(['a', 'b', 'c'], 'c', onChange)(tab.event);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(tab.preventDefault).not.toHaveBeenCalled();
    expect(f0).toHaveBeenCalledTimes(1);
  });

  it('a group with nothing chosen is entered at the first cell going forward and the last going back', () => {
    const onChange = vi.fn();
    const cells = [{ focus: vi.fn() }, { focus: vi.fn() }, { focus: vi.fn() }];
    radioKeys(['a', 'b', 'c'], 'x', onChange)(keyEvent('ArrowRight', cells).event);
    expect(onChange).toHaveBeenLastCalledWith('a');
    radioKeys(['a', 'b', 'c'], 'x', onChange)(keyEvent('ArrowLeft', cells).event);
    expect(onChange).toHaveBeenLastCalledWith('c');
    const calls = onChange.mock.calls.length;
    const tab = keyEvent('Tab', cells);
    radioKeys(['a', 'b', 'c'], 'x', onChange)(tab.event);
    expect(onChange).toHaveBeenCalledTimes(calls);
    expect(tab.preventDefault).not.toHaveBeenCalled();
  });
});

describe('cut', () => {
  const options = [{ value: 'site', label: 'Virtual site' }, { value: 'drawing', label: 'Drawing' }];

  it('is a radio group with one tab stop', () => {
    const markup = render(h(Cut<string>, { label: 'Picture', value: 'site', options, onChange: () => {} }));
    expect(markup).toContain('<div class="cut" role="radiogroup" aria-label="Picture">');
    expect(markup.match(/<button type="button" role="radio"/g)).toHaveLength(2);
    const first = tagWith(markup, 'data-v="site"');
    const second = tagWith(markup, 'data-v="drawing"');
    expect(first).toContain('aria-checked="true"');
    expect(first).toContain('tabindex="0"');
    expect(second).toContain('aria-checked="false"');
    expect(second).toContain('tabindex="-1"');
    expect(markup).not.toContain('aria-pressed');
  });

  it('letters cells and marks a cell in its own language', () => {
    const fig = render(h(Cut<string>, { label: 'Grade', value: 'M20', fig: true, options: [{ value: 'M20', label: 'M20' }, { value: 'M25', label: 'M25' }], onChange: () => {} }));
    expect(fig).toContain('class="cut cut--fig"');
    const hi = render(h(Cut<string>, { label: 'Language', value: 'en', options: [{ value: 'en', label: 'English', name: 'English' }, { value: 'hi', label: 'हिन्दी', lang: 'hi' }], onChange: () => {} }));
    expect(tagWith(hi, 'data-v="hi"')).toContain('lang="hi"');
    expect(tagWith(hi, 'data-v="en"')).toContain('aria-label="English"');
  });

  it('with nothing chosen keeps one tab stop', () => {
    const markup = render(h(Cut<string>, { label: 'Concrete', value: '' as string, options: [{ value: 'M20', label: 'M20' }, { value: 'M25', label: 'M25' }], onChange: () => {} }));
    expect(markup).not.toContain('aria-checked="true"');
    expect(tagWith(markup, 'data-v="M20"')).toContain('tabindex="0"');
    expect(tagWith(markup, 'data-v="M25"')).toContain('tabindex="-1"');
  });
});

describe('staff', () => {
  const cells = [
    { value: 2 as number | string, mark: '2', level: '+6.450', name: 'Second floor, level +6.450' },
    { value: 'all' as number | string, mark: 'All', name: 'All floors', word: true },
  ];

  it('letters floor and level, and names each cell', () => {
    const markup = render(h(Staff<number | string>, { label: 'Floor', value: 'all', edge: true, cells, onChange: () => {} }));
    expect(markup).toContain('<div class="staff lvl" role="radiogroup" aria-label="Floor">');
    const first = tagWith(markup, 'data-v="2"');
    expect(first).toContain('aria-checked="false"');
    expect(first).toContain('tabindex="-1"');
    expect(first).toContain('aria-label="Second floor, level +6.450"');
    expect(markup).toContain('<span class="fl">2</span><span class="lv">+6.450</span>');
    const second = tagWith(markup, 'data-v="all"');
    expect(second).toContain('aria-checked="true"');
    expect(second).toContain('tabindex="0"');
    expect(markup).toContain('<span class="fl al">All</span>');
    const secondButton = markup.slice(markup.indexOf('data-v="all"'));
    expect(secondButton).not.toContain('class="lv"');
  });

  it('can be held', () => {
    const held = render(h(Staff<number | string>, { label: 'Floor', value: 2, inert: true, cells, onChange: () => {} }));
    expect(tagWith(held, 'class="staff"')).toContain('inert');
    const free = render(h(Staff<number | string>, { label: 'Floor', value: 2, cells, onChange: () => {} }));
    expect(tagWith(free, 'class="staff"')).not.toContain('inert');
  });

  it('with nothing chosen keeps one tab stop', () => {
    const markup = render(h(Staff<number | string>, { label: 'Floor', value: 'none', cells, onChange: () => {} }));
    expect(markup).not.toContain('aria-checked="true"');
    expect(tagWith(markup, 'data-v="2"')).toContain('tabindex="0"');
    expect(tagWith(markup, 'data-v="all"')).toContain('tabindex="-1"');
  });
});

describe('the old switch', () => {
  it('is untouched', () => {
    const markup = render(h(Switch<string>, { label: 'Picture', value: 'a', options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }], onChange: () => {} }));
    expect(markup).toContain('class="switch"');
    expect(markup).toContain('aria-pressed');
  });
});

const CSS_PATH = new URL('../../styles/system.css', import.meta.url);
const css = existsSync(CSS_PATH) ? readFileSync(CSS_PATH, 'utf8') : '';

describe('a cell inks in one step', () => {
  it.skipIf(!css.includes('.staff'))('neither part has a transition on its cells', () => {
    const rules = [/\.cut > \* \{[^}]*\}/, /\.staff > \* \{ position: relative;[^}]*\}/].map((re) => css.match(re)?.[0] ?? '');
    for (const rule of rules) expect(rule).not.toContain('transition');
  });
});
