import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { Privacy } from '../Privacy';
import { countPhrase, providerNames } from './privacy';

function render(lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: h(Privacy) }));
}

describe('providerNames', () => {
  it('names the provider the server names', () => {
    expect(providerNames('gemini').api[0]).toBe('Google’s Gemini API');
    expect(providerNames('anthropic').api).toEqual(['Anthropic’s Claude API', 'Anthropic के Claude API']);
    expect(providerNames('gemini').who).toEqual(['Google', 'Google']);
    expect(providerNames('anthropic').who).toEqual(['Anthropic', 'Anthropic']);
    expect(providerNames(undefined).api[0]).toBe('the model’s provider');
    expect(providerNames('none').who).toEqual(['The provider', 'प्रोवाइडर']);
  });
});

describe('countPhrase', () => {
  it('counts in words', () => {
    expect(countPhrase(1, 'check')).toEqual(['1 check', '1 जाँच']);
    expect(countPhrase(3, 'check')).toEqual(['3 checks', '3 जाँचें']);
    expect(countPhrase(1, 'issue')[0]).toBe('1 issue');
    expect(countPhrase(0, 'issue')[0]).toBe('0 issues');
    expect(countPhrase(2, 'issue')).toEqual(['2 issues', '2 इश्यू']);
  });
});

describe('the settings page', () => {
  it('before the server answers, no number is shown', () => {
    const markup = render();
    expect(markup).toContain('The number has not loaded.');
    for (const banned of ['30', 'Gemini', 'three pictures', 'तीन तस्वीरें']) expect(markup).not.toContain(banned);
  });

  it('is the designed screen', () => {
    const markup = render();
    expect(markup).toMatch(/<h1 class="sh-h">Settings<\/h1>/);
    expect(markup).toMatch(/<div class="switch"[^>]*><button[^>]*aria-pressed="true"[^>]*>English<\/button><button[^>]*aria-pressed="false"[^>]*>हिन्दी<\/button><\/div>/);
    const kept = markup.match(/<ul class="sh-kept">(.*?)<\/ul>/)?.[1] ?? '';
    expect(kept.match(/<li>/g)?.length).toBeLessThanOrEqual(5);
    expect(markup.match(/<details class="more"/g)).toHaveLength(3);
    expect(markup).toMatch(/<button[^>]*class="btn2"[^>]*>Erase my checks and issues/);
    expect(markup).not.toContain('<footer');
  });

  it('is all there in Hindi', () => {
    const markup = render('hi');
    expect(markup).toContain('सेटिंग');
    expect(markup).toContain('क्या रखा जाता है, क्या नहीं');
    expect(markup).toContain('मेरी जाँचें और इश्यू मिटाएँ');
  });
});
