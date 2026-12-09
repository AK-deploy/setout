// @vitest-environment jsdom
import { createElement as h } from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { api } from '../../lib/api';
import { Privacy } from '../Privacy';
import { countPhrase, projectsKept, providerNames } from './privacy';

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

describe('the erase question', () => {
  async function ask(lang: UiLanguage): Promise<string> {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} });
    vi.spyOn(api, 'health').mockResolvedValue({ ok: true } as never);
    vi.spyOn(api, 'checks').mockResolvedValue([{}, {}, {}] as never);
    vi.spyOn(api, 'issues').mockResolvedValue([{}] as never);
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(h(LanguageProvider, { initial: lang, children: h(Privacy) }));
    });
    const open = [...host.querySelectorAll('button')].find((b) => b.className.includes('btn2'));
    await act(async () => {
      open?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const band = host.innerHTML;
    root.unmount();
    host.remove();
    return band;
  }

  it('names what is erased and does not say from where', async () => {
    const band = await ask('en');
    expect(band.replace(/<[^>]+>/g, '')).toContain('Erase 3 checks and 1 issue now. Projects stay, so printed sheets keep working.');
    expect(band).not.toContain('from this phone');
  });

  it('says the same in Hindi', async () => {
    const band = await ask('hi');
    expect(band.replace(/<[^>]+>/g, '')).toContain('3 जाँचें और 1 इश्यू अभी मिटाएँ। प्रोजेक्ट रहेंगे, ताकि छपी शीट काम करती रहें।');
    expect(band).not.toContain('इस फ़ोन से');
  });
});

describe('what the settings page says about projects', () => {
  it('says when a project is deleted, with the days the server reports', () => {
    expect(projectsKept(30)).toEqual(['A project is deleted 30 days after it was made or last used for a check.', 'प्रोजेक्ट बनने या उससे आख़िरी जाँच होने के 30 दिन बाद हटा दिया जाता है।']);
    expect(projectsKept(7)[0]).toContain(' 7 days ');
  });

  async function loaded(lang: UiLanguage): Promise<string> {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} });
    vi.spyOn(api, 'health').mockResolvedValue({ ok: true, version: '0.1.0', commit: null, mode: 'no_model', model: 'none', store: 'files', region: 'asia-south1', retentionDays: 30, provider: 'none' } as never);
    vi.spyOn(api, 'checks').mockResolvedValue([] as never);
    vi.spyOn(api, 'issues').mockResolvedValue([] as never);
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(h(LanguageProvider, { initial: lang, children: h(Privacy) }));
    });
    const text = host.textContent ?? '';
    root.unmount();
    host.remove();
    return text;
  }

  it('on the page: checks go after the days, a project after the days since it was made or last checked, and no sentence says projects are kept for ever', async () => {
    const en = await loaded('en');
    expect(en).toContain('Checks are deleted after 30 days.');
    expect(en).toContain('Projects you create: the grid, sizes and sheet positions you typed in. A project is deleted 30 days after it was made or last used for a check.');
    expect(en).not.toContain('not deleted');
    // With no model connected the page says so, whatever word the server uses for it.
    expect(en).toContain('On this server no AI model is connected, so no picture is sent anywhere.');
    const hi = await loaded('hi');
    expect(hi).toContain('प्रोजेक्ट बनने या उससे आख़िरी जाँच होने के 30 दिन बाद हटा दिया जाता है।');
    expect(hi).not.toContain('नहीं हटाए जाते');
  });
});
