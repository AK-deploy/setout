import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { LanguageProvider, type UiLanguage } from '../lib/i18n';
import { Live } from './Live';

vi.mock('../lib/router', async (original) => ({ ...(await original<typeof import('../lib/router')>()), useQuery: () => new URLSearchParams('') }));
vi.stubGlobal('localStorage', {
  getItem: () => null,
  setItem: () => undefined,
  removeItem: () => undefined,
});
vi.stubGlobal('location', { origin: 'https://example.test', search: '', pathname: '/a/shanti-a/P1', hash: '' });

function render(anchorId: string, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: h(Live, { projectId: 'shanti-a', anchorId }) }));
}

const source = readFileSync(new URL('./Live.tsx', import.meta.url), 'utf8');

/** The keys after `from` in the markup, in order: each as its opening tag, its inner markup and its text. */
function keys(markup: string, from: string): { tag: string; inner: string; text: string }[] {
  const block = markup.slice(markup.indexOf(from));
  return [...block.matchAll(/<(a|button)\b([^>]*\bclass="key[^"]*"[^>]*)>([\s\S]*?)<\/\1>/g)].map((m) => ({ tag: m[2] ?? '', inner: m[3] ?? '', text: (m[3] ?? '').replace(/<[^>]+>/g, '') }));
}

describe('a structure sheet opens on its sheet', () => {
  it('shows the mark, the name, where to stand, and two keys', () => {
    const markup = render('P1');
    expect(markup.startsWith('<div class="page s6">')).toBe(true);
    expect(markup).toContain('P1');
    expect(markup.match(/<h1/g)).toHaveLength(1);
    expect(markup).toContain('front, left corner');
    expect(markup).toContain('Where to stand');
    expect(markup).toMatch(/<footer[^>]*>[\s\S]*Shanti Residency Block A/);
    const found = keys(markup, '<footer');
    expect(found.map((k) => k.text)).toEqual(['Check a photo', 'Start camera']);
    expect(found[0]?.tag).toContain('href="/a/shanti-a/P1?photo=1"');
    expect(found[1]?.tag).toContain('key key--ink');
    for (const k of found) expect(k.inner).not.toContain('<svg');
    expect(markup).toMatch(/aria-checked="true"[^>]*aria-label="P1, front, left corner"/);
    expect(markup).toMatch(/<div class="cam[^"]*"[^>]*\bhidden/);
  });

  it('says it in Hindi', () => {
    const markup = render('P1', 'hi');
    expect(markup).toContain('सामने, बायाँ कोना');
    expect(keys(markup, '<footer').map((k) => k.text)).toEqual(['फ़ोटो जाँचें', 'कैमरा शुरू करें']);
  });
});

describe('what left the page', () => {
  it('has none of the old sentences, header or switch', () => {
    const markup = render('P1');
    for (const gone of ['Stand about 1 m', 'First time on this phone', 'The demo block is not built', 'Print this sheet', 'Measure the camera again', 'On a laptop?', 'Scan this with', 'class="hdr"', 'class="lang"']) {
      expect(markup).not.toContain(gone);
    }
  });

  it('is built on the sheet and the new camera view', () => {
    for (const old of ['LiveBand', 'LiveStart', 'PhonePage', 'useFrame', 'scopeLine']) expect(source).not.toContain(old);
    for (const now of ['onStations: setSeen', 'ready={settled}', '<CheckKey']) expect(source).toContain(now);
  });
});

describe('a sheet that does not exist', () => {
  it('says so and offers its sheets', () => {
    const markup = render('P9');
    expect(markup).toContain('This project has no sheet called P9.');
    expect(keys(markup, '<main').map((k) => k.text)).toEqual(['See its sheets']);
  });
});
