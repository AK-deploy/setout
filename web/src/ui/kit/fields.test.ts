import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { Field } from './Field';
import { FigureField } from './FigureField';
import { TextField, placeholderOk } from './TextField';

function render(node: ReactElement, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

const noop = () => {};
const text = (extra: Record<string, unknown> = {}) =>
  render(h(TextField, { label: 'Project name', value: '', onChange: noop, placeholder: 'Project name', ...extra }));
const figure = (extra: Record<string, unknown> = {}) =>
  render(h(FigureField, { name: 'Bay 1 to 2, in millimetres', value: '3600', onChange: noop, ...extra }));

describe('text field', () => {
  it('a text field is a named input with the writing rule', () => {
    const markup = text();
    expect(markup).toContain('<label class="fldl"><span class="sr">Project name</span><input class="fld"');
    expect(markup).toContain('type="text"');
    expect(markup.toLowerCase()).toContain('autocomplete="off"');
    expect(markup).toContain('placeholder="Project name"');
    expect(markup).toContain('value=""');
    expect(text({ shown: true })).toContain('<span class="lab">Project name</span>');
    expect(text({ className: 'ask' })).toContain('class="fldl ask"');
    const passed = text({ enterKeyHint: 'send', lang: 'en' });
    expect(passed.toLowerCase()).toContain('enterkeyhint="send"');
    expect(passed).toContain('lang="en"');
  });

  it('a placeholder is a name, not a sentence', () => {
    expect(placeholderOk('Project name')).toBe(true);
    expect(placeholderOk('प्रोजेक्ट का')).toBe(true);
    expect(placeholderOk(undefined)).toBe(true);
    expect(placeholderOk('')).toBe(true);
    expect(placeholderOk('Type the project name')).toBe(false);
    expect(placeholderOk('Name.')).toBe(false);
    expect(placeholderOk('Name?')).toBe(false);
  });
});

describe('figure field', () => {
  it('a figure is a numeric input named by what it measures', () => {
    const markup = figure();
    expect(markup.match(/<input/g)).toHaveLength(1);
    expect(markup).toContain('class="figf"');
    expect(markup.toLowerCase()).toContain('inputmode="numeric"');
    expect(markup).toContain('value="3600"');
    expect(markup).toContain('aria-label="Bay 1 to 2, in millimetres"');
    expect(markup).not.toContain('aria-invalid');
    expect(markup.toLowerCase()).not.toContain('readonly');
  });

  it('an unsure figure is boxed in red pen and says where its note is', () => {
    const unsure = figure({ state: 'unsure', describedBy: 'chk' });
    expect(unsure).toContain('class="figf is-unsure"');
    expect(unsure).toContain('aria-describedby="chk"');
    const wrong = figure({ state: 'wrong' });
    expect(wrong).toContain('class="figf is-wrong"');
    expect(wrong).toContain('aria-invalid="true"');
  });

  it('a lettered figure is read only and out of the tab order', () => {
    const lettered = figure({ readOnly: true });
    expect(lettered.toLowerCase()).toContain('readonly=""');
    expect(lettered.toLowerCase()).toContain('tabindex="-1"');
    const placed = figure({ style: { left: '12%', top: '40%' } });
    expect(placed).toContain('style="');
    expect(placed).toContain('left:12%');
    expect(placed).toContain('top:40%');
    expect(figure({ className: 'sm' })).toContain('class="figf sm"');
  });
});

describe('the old field', () => {
  it('the old Field is untouched', () => {
    expect(render(h(Field, { label: 'Name', children: h('input') }))).toContain('<label class="field">');
  });
});
