// @vitest-environment jsdom
import { createElement as h } from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { api } from '../../lib/api';

let search = '';
vi.mock('../../lib/router', async (original) => ({ ...(await original<typeof import('../../lib/router')>()), useQuery: () => new URLSearchParams(search) }));

import { Privacy } from '../Privacy';
import { measuredNotes } from '../start/measured';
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

function plain(markup: string): string {
  return markup
    .replace(/<span class="sr">.*?<\/span>/g, '')
    .replace(/<h1 class="sr">.*?<\/h1>/g, '')
    .replace(/ aria-label="[^"]*"/g, '')
    .replace(/<[^>]+>/g, ' ');
}

describe('the settings page: a title block of three rows', () => {
  it('is a sheet of the design with the name, three rows and the title block', () => {
    const markup = render();
    expect(markup.startsWith('<div class="page settings">')).toBe(true);
    expect(markup.match(/<h1 class="sr">Settings<\/h1>/g)).toHaveLength(1);
    expect(markup).toContain('<p class="wm" aria-label="Setout" role="img">');
    const rows = markup.match(/<ul class="rows set">(.*?)<\/ul>/)?.[1] ?? '';
    expect(rows.match(/<li>/g)).toHaveLength(3);
    const [first = '', second = '', third = ''] = rows.split('<li>').slice(1);
    expect(first).toContain('<span class="t-title">Language</span>');
    expect(first).toMatch(/role="radiogroup"[^>]*aria-label="Language"|aria-label="Language"[^>]*role="radiogroup"/);
    expect(first).toMatch(/<button[^>]*role="radio"[^>]*aria-checked="true"[^>]*lang="en"[^>]*>English<\/button>/);
    expect(first).toMatch(/<button[^>]*role="radio"[^>]*aria-checked="false"[^>]*lang="hi"[^>]*>हिन्दी<\/button>/);
    expect(second).toMatch(/<a [^>]*href="\/privacy\?view=measured"[^>]*class="set-go"|<a [^>]*class="set-go"[^>]*href="\/privacy\?view=measured"/);
    expect(second).toContain('What was measured');
    expect(second).toContain('pg pg-next');
    expect(third).toContain('Checks and issues');
    expect(third).toContain('class="key key--tool set-erase"');
    expect(third).toContain('<span>Erase</span>');
    const foot = markup.match(/<footer.*<\/footer>/)?.[0] ?? '';
    expect(foot).toContain('<p class="t1">Settings</p>');
    expect(foot).toContain('href="/"');
    expect(foot).not.toContain('tb-act');
  });

  it('has no sentence left on it', () => {
    const markup = render();
    const text = plain(markup);
    for (const mark of ['.', '।', '?', '!']) expect(text).not.toContain(mark);
    for (const banned of ['Kept and not kept', 'What is kept', 'never leaves', 're-encoded', 'Gemini', 'days']) expect(markup).not.toContain(banned);
    for (const banned of ['class="switch"', '<details', 'class="btn2"', 'class="hdr"']) expect(markup).not.toContain(banned);
  });

  it('is all there in Hindi', () => {
    const markup = render('hi');
    for (const word of ['भाषा', 'क्या नापा गया', 'जाँचें और इश्यू', 'मिटाएँ']) expect(markup).toContain(word);
    expect(markup).toMatch(/<button[^>]*role="radio"[^>]*aria-checked="false"[^>]*lang="en"[^>]*>English<\/button>/);
    expect(markup).toMatch(/<button[^>]*role="radio"[^>]*aria-checked="true"[^>]*lang="hi"[^>]*>हिन्दी<\/button>/);
  });
});

describe('the measured page is a state of this route', () => {
  it('shows the notes sheet for ?view=measured and no rows', () => {
    search = 'view=measured';
    let markup: string;
    try {
      markup = render();
    } finally {
      search = '';
    }
    expect(markup).toContain('<div class="page notes-sheet">');
    expect(markup).not.toContain('class="rows set"');
  });
});

describe('the erase question', () => {
  async function ask(lang: UiLanguage): Promise<string> {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} });
    vi.spyOn(api, 'health').mockResolvedValue({ ok: true, version: '0.1.0' } as never);
    vi.spyOn(api, 'checks').mockResolvedValue([{}, {}, {}] as never);
    vi.spyOn(api, 'issues').mockResolvedValue([{}] as never);
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(h(LanguageProvider, { initial: lang, children: h(Privacy) }));
    });
    const open = [...host.querySelectorAll('button')].find((b) => b.className.includes('set-erase'));
    await act(async () => {
      open?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const page = host.innerHTML;
    root.unmount();
    host.remove();
    return page;
  }

  it('puts the counts in the row and two keys in the title block', async () => {
    const page = await ask('en');
    const rows = page.match(/<ul class="rows set">(.*?)<\/ul>/)?.[1] ?? '';
    const third = rows.split('<li>')[3] ?? '';
    expect(third.replace(/<[^>]+>/g, '')).toBe('3 checks, 1 issue');
    expect(third).not.toContain('<button');
    const act = page.match(/<div class="tb-act">(.*?)<\/div>/)?.[1] ?? '';
    expect(act.indexOf('<span>Erase now</span>')).toBeGreaterThanOrEqual(0);
    expect(act.indexOf('<span>Erase now</span>')).toBeLessThan(act.indexOf('<span>Keep</span>'));
    expect(act).toContain('class="key key--ink set-keep"');
    expect(page).not.toContain('Projects stay');
  });

  it('says the same in Hindi', async () => {
    const page = await ask('hi');
    const rows = page.match(/<ul class="rows set">(.*?)<\/ul>/)?.[1] ?? '';
    expect((rows.split('<li>')[3] ?? '').replace(/<[^>]+>/g, '')).toBe('3 जाँचें, 1 इश्यू');
    expect(page).toContain('<span>अभी मिटाएँ</span>');
    expect(page).toContain('<span>रहने दें</span>');
  });
});

describe('after erasing', () => {
  async function erased(lang: UiLanguage): Promise<string> {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} });
    vi.spyOn(api, 'health').mockResolvedValue({ ok: true, version: '0.1.0' } as never);
    vi.spyOn(api, 'checks').mockResolvedValue([{}, {}, {}] as never);
    vi.spyOn(api, 'issues').mockResolvedValue([{}] as never);
    vi.spyOn(api, 'erase').mockResolvedValue({ checks: 3, issues: 1 } as never);
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(h(LanguageProvider, { initial: lang, children: h(Privacy) }));
    });
    const press = async (match: (b: HTMLButtonElement) => boolean) => {
      const key = [...host.querySelectorAll('button')].find(match);
      await act(async () => {
        key?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
    };
    await press((b) => b.className.includes('set-erase'));
    await press((b) => b.textContent === (lang === 'en' ? 'Erase now' : 'अभी मिटाएँ'));
    const page = host.innerHTML;
    root.unmount();
    host.remove();
    return page;
  }

  it('is the label again, with a tick that carries the sentence as its name', async () => {
    const page = await erased('en');
    const third = (page.match(/<ul class="rows set">(.*?)<\/ul>/)?.[1] ?? '').split('<li>')[3] ?? '';
    expect(third).toContain('Checks and issues');
    expect(third).toContain('role="status"');
    expect(third).toContain('pg pg-tick');
    expect(third).toContain('<span class="sr">Erased 3 checks and 1 issue.</span>');
    expect(page).not.toContain('tb-act');
  });

  it('says it in Hindi', async () => {
    const page = await erased('hi');
    expect(page).toContain('3 जाँचें और 1 इश्यू मिटाए गए।');
  });
});

describe('the build number is the mark, once it is known', () => {
  it('stands in the mark cell after the server answers, and not before', async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} });
    vi.spyOn(api, 'health').mockResolvedValue({ ok: true, version: '0.1.0' } as never);
    vi.spyOn(api, 'checks').mockResolvedValue([] as never);
    vi.spyOn(api, 'issues').mockResolvedValue([] as never);
    expect(render()).not.toContain('tb-mark');
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(h(LanguageProvider, { initial: 'en', children: h(Privacy) }));
    });
    expect(host.innerHTML).toContain('<span class="m" role="img" aria-label="Version 0.1.0">0.1.0</span>');
    root.unmount();
    host.remove();
  });
});

describe('what the settings page says about projects', () => {
  it('says when a project is deleted, with the days the server reports', () => {
    expect(projectsKept(30)).toEqual(['A project is deleted 30 days after it was made or last used for a check.', 'प्रोजेक्ट बनने या उससे आख़िरी जाँच होने के 30 दिन बाद हटा दिया जाता है।']);
    expect(projectsKept(7)[0]).toContain(' 7 days ');
  });

  it('is on the measured page: checks go after the days, a project after the days since it was made or last checked, and no note says projects are kept for ever', () => {
    const notes = measuredNotes({ mode: 'live', provider: 'gemini', region: 'local', retentionDays: 30 }).flatMap((g) => g.notes);
    const en = notes.map((n) => n[0]);
    const hi = notes.map((n) => n[1]);
    expect(en).toContain(projectsKept(30)[0]);
    expect(en).toContain('Checks are deleted after 30 days.');
    expect(hi).toContain(projectsKept(30)[1]);
    for (const note of en) expect(note).not.toMatch(/for ever|forever|never deleted/i);
  });
});
