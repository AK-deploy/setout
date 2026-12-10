import { readFileSync } from 'node:fs';
import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BRAND } from '../../../../shared/brand';
import { LanguageProvider } from '../../lib/i18n';
import { Wordmark } from './Wordmark';

function render(node: ReactElement): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: 'en', children: node }));
}

describe('Wordmark', () => {
  it('as a heading', () => {
    const markup = render(h(Wordmark, { as: 'h1' }));
    expect(markup).toContain('<h1 class="wm" aria-label="Setout">');
    expect(markup).not.toMatch(/<h1[^>]*role=/);
    expect(markup).toContain('<span aria-hidden="true">Set</span>');
    expect(markup).toMatch(/<svg class="wm-o" viewBox="0 0 29 29" aria-hidden="true"/);
    expect(markup).toContain('<span aria-hidden="true">ut</span>');
    expect(markup.indexOf('>Set<')).toBeLessThan(markup.indexOf('<svg'));
    expect(markup.indexOf('<svg')).toBeLessThan(markup.indexOf('>ut<'));
  });

  it('as a picture', () => {
    expect(render(h(Wordmark))).toContain('<p class="wm" aria-label="Setout" role="img">');
  });

  it('the o is the control point', () => {
    const markup = render(h(Wordmark));
    expect(markup.match(/<circle/g)).toHaveLength(1);
    expect(markup).toContain('r="8.8"');
    expect(markup.match(/<path class="wm-s"/g)).toHaveLength(1);
    expect(markup.match(/<path class="wm-x" d="M14.5 2.5v24M2.5 14.5h24"/g)).toHaveLength(1);
  });

  it('the name is the constant', () => {
    expect(BRAND.name).toBe('Setout');
    const source = readFileSync(new URL('./Wordmark.tsx', import.meta.url), 'utf8');
    expect(source).not.toMatch(/'Set|"Set/);
  });

  it('its sheet', () => {
    const css = readFileSync(new URL('./wordmark.css', import.meta.url), 'utf8');
    expect(css).toContain('.wm { display: block; font: 700 84px/.92 var(--f-head); white-space: nowrap; }');
  });
});
