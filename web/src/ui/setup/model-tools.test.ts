import { readFileSync } from 'node:fs';
import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { PartsList, ViewRail } from './ModelTools';

function render(node: ReactElement, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

const NAMES: Record<"en" | "hi", string[]> = {
  en: ['Turn left', 'Turn right', 'Zoom in', 'Zoom out'],
  hi: ['बाएँ घुमाएँ', 'दाएँ घुमाएँ', 'ज़ूम बढ़ाएँ', 'ज़ूम घटाएँ'],
};

function rail(lang: 'en' | 'hi'): string {
  return render(h(ViewRail, { onTurn: () => undefined, onZoom: () => undefined }), lang);
}

describe('ViewRail', () => {
  for (const lang of ['en', 'hi'] as const) {
    it(`four keys, named, in order (${lang})`, () => {
      const markup = rail(lang);
      expect(markup.match(/role="group"/g)).toHaveLength(1);
      expect(markup).toContain(`aria-label="${lang === 'en' ? 'View' : 'व्यू'}"`);
      const buttons = markup.match(/<button\b[^>]*>.*?<\/button>/g) ?? [];
      expect(buttons).toHaveLength(4);
      buttons.forEach((b, i) => {
        expect(b).toContain('class="tk"');
        expect(b).toContain(`aria-label="${NAMES[lang][i]}"`);
        expect(b.match(/<svg\b/g)).toHaveLength(1);
        expect(b).toMatch(/<svg class="pg[ "][^>]*aria-hidden="true"|<svg[^>]*class="pg[ "][^>]*aria-hidden="true"/);
        // No text node holds a letter: the rail has no seen word.
        const text = b.replace(/<[^>]*>/g, '');
        expect(text).not.toMatch(/\p{L}/u);
      });
    });
  }
});

describe('PartsList', () => {
  const parts = [
    { id: 'c1', name: 'Column C1' },
    { id: 'b2', name: 'Beam B2' },
    { id: 's3', name: 'Slab S3' },
  ];
  for (const lang of ['en', 'hi'] as const) {
    it(`the parts as a list (${lang})`, () => {
      const markup = render(h(PartsList, { parts, onPick: () => undefined }), lang);
      expect(markup).toContain('class="plist"');
      expect(markup).toContain(`aria-label="${lang === 'en' ? 'Parts' : 'हिस्से'}"`);
      const buttons = markup.match(/<button\b[^>]*>.*?<\/button>/g) ?? [];
      expect(buttons).toHaveLength(3);
      buttons.forEach((b, i) => {
        expect(b).toContain(`data-id="${parts[i]?.id}"`);
        expect(b.replace(/<[^>]*>/g, '')).toBe(parts[i]?.name);
        expect(b).toContain(i === 0 ? 'tabindex="0"' : 'tabindex="-1"');
      });
    });
  }
});

describe('ModelTools source', () => {
  it('holds no transition and no colour', () => {
    const src = readFileSync(new URL('./ModelTools.tsx', import.meta.url), 'utf8');
    expect(src).not.toMatch(/transition/);
    expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
  });
});
