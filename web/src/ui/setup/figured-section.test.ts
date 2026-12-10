import { type ReactNode, createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { shotPage } from '../draw/testing/shot';
import { FiguredSection, type FiguredSectionProps } from './FiguredSection';

const props = (over: Partial<FiguredSectionProps> = {}): FiguredSectionProps => ({
  storeys: 4,
  slab: '125',
  storeyHeight: '3000',
  plinth: '450',
  boxed: new Set(),
  onFigure: () => undefined,
  onStoreys: () => undefined,
  onStoreysSeen: () => undefined,
  onTouch: () => undefined,
  ...over,
});

const render = (node: ReactNode, lang: UiLanguage = 'en'): string => renderToStaticMarkup(createElement(LanguageProvider, { initial: lang, children: node }));
const section = (over: Partial<FiguredSectionProps> = {}, lang: UiLanguage = 'en'): string => render(createElement(FiguredSection, props(over)), lang);
const inputs = (html: string): string[] => html.match(/<input[^>]*>/g) ?? [];
const inputOf = (html: string, id: string): string => inputs(html).find((i) => i.includes(`id="${id}"`)) ?? '';
const buttons = (html: string): string[] => html.match(/<button[^>]*>/g) ?? [];

describe('FiguredSection', () => {
  it('three figures on the strings, named by what they measure', () => {
    const html = section();
    expect(inputs(html)).toHaveLength(3);
    const want: [string, string, string][] = [
      ['f-slab', '125', 'Slab thickness'],
      ['f-storeyHeight', '3000', 'Floor to floor'],
      ['f-plinth', '450', 'Plinth height'],
    ];
    for (const [id, value, name] of want) {
      const i = inputOf(html, id);
      expect(i).toMatch(/class="figf/);
      expect(i).toContain(`value="${value}"`);
      expect(i).toContain(`aria-label="${name}"`);
      expect(i).toMatch(/style="[^"]*left:[\d.]+%/);
      expect(i).toMatch(/style="[^"]*top:[\d.]+%/);
    }
    expect(html).toContain('+0.450');
    expect(html).toContain('+12.450');
    expect(html).toContain('+15.450');
  });

  it('the storey steppers', () => {
    const html = section();
    const all = buttons(html);
    expect(all).toHaveLength(2);
    expect(all.some((b) => b.includes('aria-label="Add a storey"'))).toBe(true);
    expect(all.some((b) => b.includes('aria-label="Remove the top storey"'))).toBe(true);
    for (const b of all) expect(b).toContain('type="button"');
    expect(section({ storeys: 1 })).not.toContain('Remove the top storey');
    expect(section({ storeys: 1 })).toContain('Add a storey');
    expect(section({ storeys: 8 })).not.toContain('Add a storey');
    expect(section({ storeys: 8 })).toContain('Remove the top storey');
  });

  it('levels only when the heights are written', () => {
    const none = section({ plinth: '' });
    expect(none).not.toContain('+0.');
    expect(none).not.toContain('+3.');
    const wrong = section({ storeyHeight: '99' });
    expect(inputOf(wrong, 'f-storeyHeight')).toContain('is-wrong');
    expect(wrong).not.toContain('+0.');
    expect(wrong).not.toContain('+3.');
  });

  it('an unsure height is boxed; an unsure storey count gets a query key', () => {
    const h = section({ boxed: new Set(['f-plinth']) });
    const p = inputOf(h, 'f-plinth');
    expect(p).toContain('is-unsure');
    expect(p).toContain('aria-describedby="np-chk"');
    expect(h.match(/class="uq"/g) ?? []).toHaveLength(1);

    const s = section({ boxed: new Set(['f-storeys']) });
    const keys = buttons(s).filter((b) => b.includes('id="f-storeys"'));
    expect(keys).toHaveLength(1);
    expect(keys[0]).toContain('class="uq uq--key"');
    expect(keys[0]).toContain('aria-label="Number of storeys"');
    expect(keys[0]).toContain('aria-describedby="np-chk"');
    expect(s).toMatch(/id="f-storeys"[^>]*>(<[^>]*>)*[^]*?pg pg-query/);
    expect(inputs(s).some((i) => i.includes('is-unsure'))).toBe(false);
  });

  it('the reading line and the delays', () => {
    const html = section({ reveal: true });
    expect(html.match(/class="scan"/g) ?? []).toHaveLength(1);
    for (const id of ['f-slab', 'f-storeyHeight', 'f-plinth']) {
      const i = inputOf(html, id);
      expect(i).toContain('a-appear');
      expect(i).toMatch(/--d:calc\(var\(--sd\) \+ /);
    }
    expect(section()).not.toContain('class="scan"');
  });

  it('the title, in both languages', () => {
    expect(section()).toContain('<h2 class="t-title">Section</h2>');
    const hi = section({ boxed: new Set(['f-storeys']) }, 'hi');
    expect(hi).toContain('सेक्शन');
    expect(hi).toContain('aria-label="स्लैब की मोटाई"');
    expect(hi).toContain('aria-label="एक मंज़िल जोड़ें"');
    expect(hi).toContain('aria-label="मंज़िलों की संख्या"');
  });

  it('looking', () => {
    const css = ['web/src/ui/draw/hatch.css', 'web/src/ui/draw/figures.css', 'web/src/ui/setup/new-project.css'];
    const a = section();
    const b = section({ boxed: new Set(['f-storeys', 'f-plinth']) });
    shotPage('figured-section', `<div class="s8 page go">${a}${b}</div>`, css);
  });
});
