import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LanguageProvider, chosenLanguage, phoneLanguage, useT } from './i18n';

function Chosen() {
  return createElement('span', null, String(useT().chosen));
}
function Lang() {
  return createElement('span', null, useT().lang);
}
function both(initial?: 'en' | 'hi') {
  return renderToStaticMarkup(createElement(LanguageProvider, { initial, children: [createElement(Chosen, { key: 'c' }), createElement(Lang, { key: 'l' })] }));
}

afterEach(() => vi.unstubAllGlobals());

describe('the address chooses, then the saved choice', () => {
  it('reads ?lang, then the saved value, else nothing', () => {
    expect(chosenLanguage('?lang=hi', undefined)).toBe('hi');
    expect(chosenLanguage('?lang=en', 'hi')).toBe('en');
    expect(chosenLanguage('?photo=1', 'hi')).toBe('hi');
    expect(chosenLanguage('?lang=fr', undefined)).toBeUndefined();
    expect(chosenLanguage('', undefined)).toBeUndefined();
    expect(chosenLanguage(undefined, 'de')).toBeUndefined();
    expect(chosenLanguage('', 42)).toBeUndefined();
  });
});

describe("the phone's language is a guess, never a choice", () => {
  it('is Hindi only for a Hindi tag', () => {
    expect(phoneLanguage('hi-IN')).toBe('hi');
    expect(phoneLanguage('HI')).toBe('hi');
    expect(phoneLanguage('en-GB')).toBe('en');
    expect(phoneLanguage('mr-IN')).toBe('en');
    expect(phoneLanguage(undefined)).toBe('en');
  });
});

describe('a provider with an initial language has a choice', () => {
  it('says true with an initial language and with no provider', () => {
    expect(renderToStaticMarkup(createElement(LanguageProvider, { initial: 'hi', children: createElement(Chosen) }))).toBe('<span>true</span>');
    expect(renderToStaticMarkup(createElement(Chosen))).toBe('<span>true</span>');
  });
});

describe('with nothing in the address and nothing stored there is no choice', () => {
  const store = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };
  it('opens in the phone language without a choice', () => {
    vi.stubGlobal('location', { search: '' });
    vi.stubGlobal('localStorage', store);
    vi.stubGlobal('navigator', { language: 'hi-IN' });
    expect(both()).toBe('<span>false</span><span>hi</span>');
  });
  it('counts ?lang=en as a choice', () => {
    vi.stubGlobal('location', { search: '?lang=en' });
    vi.stubGlobal('localStorage', store);
    vi.stubGlobal('navigator', { language: 'hi-IN' });
    expect(both()).toBe('<span>true</span><span>en</span>');
  });
});
