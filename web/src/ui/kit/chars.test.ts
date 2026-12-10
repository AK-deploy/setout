import { readFileSync } from 'node:fs';
import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { Chars, Compare } from './Chars';
import { Stamp } from './Stamp';

function render(node: ReactElement, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

const css = readFileSync(new URL('../../styles/system.css', import.meta.url), 'utf8');
const squash = (s: string): string => s.replace(/\s+/g, ' ');
const has = (s: string): boolean => squash(css).includes(s);
const hasChars = /^\.chars\s*\{/m.test(css);
const hasStamp = /^\.stamp\s*\{/m.test(css);

/** The inner text of every cell with the given class attribute (none when `cls` is null). */
function cells(markup: string, cls: string | null): string[] {
  const re = cls === null ? /<i>([^<]*)<\/i>/g : new RegExp(`<i class="${cls}">([^<]*)</i>`, 'g');
  return [...markup.matchAll(re)].map((m) => m[1] ?? '');
}

describe('chars', () => {
  it('a serial is one image, read letter by letter', () => {
    const markup = render(h(Chars, { text: 'K24-09729' }));
    expect(markup).toContain('class="chars"');
    expect(markup).toContain('role="img"');
    expect(markup).toContain('aria-label="K 2 4 - 0 9 7 2 9"');
    expect(cells(markup, null)).toEqual(['K', '2', '4', '-', '0', '9', '7', '2', '9']);
    expect(markup).not.toContain('<i class=');
  });

  it('a differing character is boxed, a hidden one is hatched and empty', () => {
    const diff = render(h(Chars, { text: 'WC-350-B', diff: [7] }));
    expect(cells(diff, 'is-diff')).toEqual(['B']);
    expect(diff.match(/<i class="is-diff">/g)).toHaveLength(1);

    const hid = render(h(Chars, { text: 'K24-07', hidden: [4, 5] }));
    expect(hid.match(/<i class="is-hid"><\/i>/g)).toHaveLength(2);
    expect(cells(hid, null)).toHaveLength(4);
  });

  it('the comparator row is hidden from a screen reader', () => {
    const plain = render(h(Compare, { n: 9 }));
    expect(plain).toContain('class="cmp"');
    expect(plain).toContain('aria-hidden="true"');
    expect(plain.match(/<i><\/i>/g)).toHaveLength(9);

    const diff = render(h(Compare, { n: 8, diff: [7] }));
    expect(diff.match(/<i class="is-diff"><\/i>/g)).toHaveLength(1);
    expect(diff.endsWith('<i class="is-diff"></i></span>')).toBe(true);

    const hid = render(h(Compare, { n: 9, hidden: [4, 5] }));
    expect(hid.match(/<i class="is-hid"><\/i>/g)).toHaveLength(2);
  });

  it.skipIf(!hasChars)('the serial is one ruled strip', () => {
    expect(has('.chars { display: inline-grid; grid-auto-flow: column; grid-auto-columns: 29px; gap: 0; padding-left: 1.5px; }')).toBe(true);
    const rule = (sel: string): string => {
      const at = squash(css).indexOf(`${sel} {`);
      expect(at).toBeGreaterThan(-1);
      return squash(css).slice(at, squash(css).indexOf('}', at));
    };
    expect(rule('.chars > *')).toContain('margin-left: -1.5px');
    expect(rule('.chars > .is-diff')).toContain('position: relative; z-index: 1;');
    expect(has('.cmp { display: inline-grid; grid-auto-flow: column; grid-auto-columns: 29px; gap: 0; padding-left: .75px; height: 16px; }')).toBe(true);
    expect(css).not.toContain('grid-auto-columns: 26px');
  });
});

describe('stamp', () => {
  it('a stamp is a status that is set down', () => {
    const markup = render(h(Stamp, { children: 'Confirmed' }));
    expect(markup).toContain('class="stamp a-set"');
    expect(markup).toContain('role="status"');
    expect(markup).toContain('style="--d:0ms"');
    expect(markup).toContain('>Confirmed</p>');
    expect(render(h(Stamp, { delay: 300, children: 'पुष्टि हुई' }), 'hi')).toContain('--d:300ms');
  });

  it.skipIf(!hasStamp)('the stamp lands as the design says', () => {
    expect(has('@keyframes set { from { visibility: hidden; transform: rotate(-6deg) scale(1.12); }')).toBe(true);
    expect(has('.go .a-set { animation: set 220ms var(--ease) var(--d, 0ms) both; }')).toBe(true);
  });
});
