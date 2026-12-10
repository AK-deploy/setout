import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { AskRow } from './AskRow';

function row(value: string, lang: UiLanguage = 'en', busy?: boolean): string {
  const node: ReactElement = h(AskRow, { value, onChange: () => undefined, onAsk: () => undefined, busy });
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

/** The opening tag that carries `needle`, whole. */
function tagWith(markup: string, needle: string): string {
  const at = markup.indexOf(needle);
  if (at < 0) return '';
  const start = markup.lastIndexOf('<', at);
  return markup.slice(start, markup.indexOf('>', at) + 1);
}

const WORDS = {
  en: { field: 'Ask about this part', key: 'Ask', busy: 'Asking…' },
  hi: { field: 'इस हिस्से के बारे में पूछें', key: 'पूछें', busy: 'पूछ रहे हैं…' },
} as const;

describe('AskRow', () => {
  for (const lang of ['en', 'hi'] as const) {
    it(`empty: a place to write, a key that is set aside (${lang})`, () => {
      const markup = row('', lang);
      expect(markup).toContain('<label class="ask is-empty">');
      expect(markup).toContain(`<span class="sr">${WORDS[lang].field}</span>`);
      expect(markup.match(/<input\b/g)).toHaveLength(1);
      const input = tagWith(markup, '<input');
      expect(input).toContain('class="fld"');
      expect(input.toLowerCase()).toContain('maxlength="300"');
      expect(input.toLowerCase()).toContain('enterkeyhint="send"');
      expect(markup).not.toMatch(/placeholder/i);
      const key = tagWith(markup, '<button');
      expect(key).toContain('class="key send"');
      expect(key).toContain('aria-disabled="true"');
      expect(key).toContain(`aria-label="${WORDS[lang].key}"`);
      expect(markup).toContain('pg-query');
      expect(markup).not.toContain('key--ink');
    });

    it(`it inks on the second character and not while a question is out (${lang})`, () => {
      const one = row('a', lang);
      expect(tagWith(one, '<button')).toContain('aria-disabled="true"');
      expect(one).not.toContain('key--ink');
      expect(one).toContain('<label class="ask">');

      const two = tagWith(row('ab', lang), '<button');
      expect(two).toContain('key--ink');
      expect(two).not.toContain('aria-disabled');

      const busy = row('ab', lang, true);
      expect(tagWith(busy, '<button')).toContain('aria-disabled="true"');
      expect(busy).not.toContain('key--ink');
      expect(busy).toContain('class="ask-wait"');
      expect(busy).toMatch(new RegExp(`role="status">${WORDS[lang].busy}</span>`));
      expect(row('ab', lang)).not.toContain('ask-wait');
    });

    it(`no seen word (${lang})`, () => {
      for (const markup of [row('', lang), row('ab', lang, true)]) {
        const seen = markup.replace(/<span class="sr"[^>]*>.*?<\/span>/g, '').replace(/<[^>]*>/g, '');
        expect(seen).not.toMatch(/\p{L}/u);
      }
    });
  }
});
