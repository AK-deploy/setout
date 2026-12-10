import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { StepsString } from './StepsString';

const render = (current: 1 | 2 | 3, lang: UiLanguage = 'en') => renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: h(StepsString, { current }) }));

describe('the steps string', () => {
  it('three spans, a pictogram in each, in order', () => {
    const html = render(1);
    expect(html.startsWith('<ol class="steps" aria-label="Steps">')).toBe(true);
    expect(html.match(/<li/g)).toHaveLength(3);
    const read = html.indexOf('pg pg-read');
    const qr = html.indexOf('pg pg-qrsheet');
    const tick = html.indexOf('pg pg-tick');
    expect(read).toBeGreaterThan(-1);
    expect(qr).toBeGreaterThan(read);
    expect(tick).toBeGreaterThan(qr);
    expect(html.match(/<svg/g)).toHaveLength(3);
    expect(html.match(/<svg[^>]*aria-hidden="true"/g)).toHaveLength(3);
  });

  it('the span being worked on is marked and carries the bar', () => {
    const one = render(1);
    expect(one.match(/<li[^>]*aria-current="step"/)).not.toBeNull();
    expect(one.slice(one.indexOf('<li'), one.indexOf('</li>'))).toContain('aria-current="step"');
    expect(one.match(/class="steps-bar"/g)).toHaveLength(1);
    expect(one.match(/aria-current/g)).toHaveLength(1);

    const two = render(2);
    const at = two.indexOf('aria-current="step"');
    expect(at).toBeGreaterThan(two.indexOf('pg-read'));
    expect(at).toBeLessThan(two.indexOf('</li>', two.indexOf('pg-qrsheet')));
    expect(two.match(/aria-current/g)).toHaveLength(1);
    expect(two.match(/class="steps-bar"/g)).toHaveLength(1);

    const three = render(3);
    expect(three.match(/aria-current/g)).toHaveLength(1);
    expect(three.indexOf('aria-current="step"')).toBeGreaterThan(three.indexOf('pg-qrsheet'));
  });

  it('a step is named for a screen reader only', () => {
    const en = render(1);
    expect(en).toContain('<span class="sr">Drawing</span>');
    expect(en).toContain('<span class="sr">QR sheets</span>');
    expect(en).toContain('<span class="sr">Save</span>');
    const hi = render(1, 'hi');
    for (const w of ['ड्रॉइंग', 'QR शीट', 'सेव', 'aria-label="चरण"']) expect(hi).toContain(w);
    for (const html of [en, hi]) expect(html.replace(/<span class="sr">[^<]*<\/span>/g, '').replace(/<[^>]+>/g, '')).toBe('');
  });
});
