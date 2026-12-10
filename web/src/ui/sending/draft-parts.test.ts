import { existsSync, readFileSync } from 'node:fs';
import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ModelFailure } from '../../../../shared/api';
import { CREW_LANGUAGES } from '../../../../shared/languages';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { CrewLanguage, DraftNote, EditKey, SendKeys } from './Draft';

function render(node: ReactElement, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

const noop = () => undefined;

describe('SendKeys: Copy on paper, Send inked and last, no sentence', () => {
  it('renders Copy, then Send as an inked link to WhatsApp, then the live line', () => {
    const markup = render(h(SendKeys, { text: 'Hello' }));
    const copy = markup.indexOf('<button type="button" class="key"><span>Copy</span></button>');
    const send = markup.indexOf('<a ');
    expect(copy).toBe(0);
    expect(send).toBeGreaterThan(copy);
    const anchor = markup.slice(send, markup.indexOf('</a>') + 4);
    expect(anchor).toContain('class="key key--ink"');
    expect(anchor).toContain('target="_blank"');
    expect(anchor).toContain('rel="noopener"');
    expect(anchor).toMatch(/href="https:\/\/wa\.me\/[^"]*Hello/);
    expect(anchor).toContain('<span>Send</span>');
    expect(markup.endsWith('<p class="sr" aria-live="polite"></p>')).toBe(true);
  });

  it('says no sentence and holds no pictogram', () => {
    const markup = render(h(SendKeys, { text: 'Hello' }));
    expect(markup).not.toContain('Nothing is sent');
    expect(markup).not.toContain('>Send on WhatsApp<');
    expect(markup).not.toContain('pg ');
  });

  it('reads in Hindi', () => {
    const markup = render(h(SendKeys, { text: 'Hello' }), 'hi');
    expect(markup).toContain('<span>कॉपी करें</span>');
    expect(markup).toContain('<span>भेजें</span>');
  });
});

describe('EditKey says whether it is pressed', () => {
  it('Edit when not editing', () => {
    const markup = render(h(EditKey, { editing: false, onToggle: noop }));
    expect(markup).toContain('class="key key--tool"');
    expect(markup).toContain('aria-pressed="false"');
    expect(markup).toContain('<span>Edit</span>');
  });

  it('Done when editing', () => {
    const markup = render(h(EditKey, { editing: true, onToggle: noop }));
    expect(markup).toContain('aria-pressed="true"');
    expect(markup).toContain('<span>Done</span>');
  });

  it('reads in Hindi', () => {
    expect(render(h(EditKey, { editing: false, onToggle: noop }), 'hi')).toContain('<span>एडिट करें</span>');
    expect(render(h(EditKey, { editing: true, onToggle: noop }), 'hi')).toContain('<span>हो गया</span>');
  });
});

describe('CrewLanguage is a field', () => {
  it('is a label with a writing rule and one select of twelve languages', () => {
    const markup = render(h(CrewLanguage, { value: 'hi', onChange: noop }));
    expect(markup).toContain('<label class="fldl"><span class="lab">Crew language</span><select class="fld" name="crew">');
    const options = markup.match(/<option [^>]*>/g) ?? [];
    expect(options).toHaveLength(12);
    for (const l of CREW_LANGUAGES) expect(markup).toContain(`lang="${l.code}"`);
    const selected = options.filter((o) => o.includes('selected'));
    expect(selected).toHaveLength(1);
    expect(selected[0]).toContain('value="hi"');
  });

  it('reads in Hindi', () => {
    expect(render(h(CrewLanguage, { value: 'hi', onChange: noop }), 'hi')).toContain('<span class="lab">क्रू की भाषा</span>');
  });
});

describe('no model is named', () => {
  it('DraftNote renders nothing when the model answered', () => {
    expect(render(h(DraftNote, {}))).toBe('');
  });

  it('DraftNote renders the server sentence in a notice', () => {
    const failure = { message: 'The model did not answer in time.' } as ModelFailure;
    const markup = render(h(DraftNote, { failure }));
    expect(markup).toContain('class="notice"');
    expect(markup).toContain('<span lang="en">The model did not answer in time.</span>');
  });

  it('the new parts name no model', () => {
    const source = readFileSync(new URL('./Draft.tsx', import.meta.url), 'utf8');
    const parts = source.slice(source.indexOf('export function EditKey'));
    expect(parts).not.toContain('Fixed template');
    expect(parts).not.toContain('model}');
  });
});

describe('the old parts are gone', () => {
  it('Draft.tsx names none of them and the old sheet does not exist', () => {
    const source = readFileSync(new URL('./Draft.tsx', import.meta.url), 'utf8');
    for (const old of ['SendFoot', 'WrittenBy', 'CrewLanguageField', 'EditButton', 'Fixed template', 'nothingSent']) expect(source).not.toContain(old);
    expect(existsSync(new URL('./sending.css', import.meta.url))).toBe(false);
  });
});
