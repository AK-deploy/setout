import { readFileSync } from 'node:fs';
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { assess } from '../../../../shared/severity';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { Design } from '../Design';
import { sampleFindings } from './sample';

function render(node: ReactElement, initial: UiLanguage): string {
  return renderToStaticMarkup(createElement(LanguageProvider, { initial, children: node }));
}

describe('the parts page', () => {
  it('imports only the kit and its own sheet', () => {
    const source = readFileSync(new URL('../Design.tsx', import.meta.url), 'utf8');
    const paths = [...source.matchAll(/(?:from|import)\s+'([^']+)'/g)].map((m) => m[1]);
    expect(paths).toEqual(['./kit', './setup/parts.css']);
  });

  it('is one heading on a page', () => {
    const en = render(createElement(Design), 'en');
    expect(en).toContain('<h1 class="answer gut">Parts</h1>');
    expect(en.match(/<h1/g)).toHaveLength(1);
  });

  it('lets the rule table speak for itself', () => {
    for (const f of sampleFindings()) {
      const { why, reference } = assess(f.kind, f.status);
      expect(f.why).toBe(why);
      expect(f.reference).toBe(reference);
    }
  });
});
