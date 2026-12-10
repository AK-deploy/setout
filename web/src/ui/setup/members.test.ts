import { type ReactNode, createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { shotPage } from '../draw/testing/shot';
import { BarFigures, type BarFiguresProps, FiguredMember, type FiguredMemberProps } from './Members';

const render = (node: ReactNode, lang: UiLanguage = 'en'): string => renderToStaticMarkup(createElement(LanguageProvider, { initial: lang, children: node }));
const memberProps = (over: Partial<FiguredMemberProps> = {}): FiguredMemberProps => ({
  kind: 'column',
  width: '230',
  depth: '450',
  boxed: new Set(),
  onFigure: () => undefined,
  onTouch: () => undefined,
  ...over,
});
const barProps = (over: Partial<BarFiguresProps> = {}): BarFiguresProps => ({
  text: '4 nos. 16 mm + 4 nos. 12 mm',
  boxed: new Set(),
  onChange: () => undefined,
  onTouch: () => undefined,
  ...over,
});
const member = (over: Partial<FiguredMemberProps> = {}, lang: UiLanguage = 'en'): string => render(createElement(FiguredMember, memberProps(over)), lang);
const bars = (over: Partial<BarFiguresProps> = {}, lang: UiLanguage = 'en'): string => render(createElement(BarFigures, barProps(over)), lang);
const inputs = (html: string): string[] => html.match(/<input[^>]*>/g) ?? [];
const inputOf = (html: string, id: string): string => inputs(html).find((i) => i.includes(`id="${id}"`)) ?? '';
const count = (html: string, s: string): number => html.split(s).length - 1;

describe('FiguredMember', () => {
  it('a member carries its two sizes as figures', () => {
    const html = member({ bars: 8 });
    expect(inputs(html)).toHaveLength(2);
    const x = inputOf(html, 'f-columnX');
    expect(x).toContain('value="230"');
    expect(x).toContain('aria-label="Column width"');
    expect(x).toContain('class="figf');
    const z = inputOf(html, 'f-columnZ');
    expect(z).toContain('value="450"');
    expect(z).toContain('aria-label="Column depth"');
    expect(count(html, 'class="rb"')).toBe(8);
    expect(html).toContain('<h2 class="t-title">Column</h2>');
    expect(count(member(), 'class="rb"')).toBe(0);

    const beam = member({ kind: 'beam' });
    expect(inputOf(beam, 'f-beamWidth')).toContain('aria-label="Beam width"');
    expect(inputOf(beam, 'f-beamDepth')).toContain('aria-label="Beam depth"');
    expect(beam).toContain('<h2 class="t-title">Beam</h2>');
    expect(count(beam, 'class="rb"')).toBe(0);
    expect(count(member({ kind: 'beam', bars: 8 }), 'class="rb"')).toBe(0);

    expect(inputOf(member({ width: '90' }), 'f-columnX')).toContain('is-wrong');
    expect(inputOf(member({ width: '90' }), 'f-columnZ')).not.toContain('is-wrong');
    const unsure = member({ kind: 'beam', boxed: new Set(['f-beamDepth']) });
    expect(inputOf(unsure, 'f-beamDepth')).toContain('is-unsure');
    expect(inputOf(unsure, 'f-beamDepth')).toContain('aria-describedby="np-chk"');
    expect(inputOf(unsure, 'f-beamWidth')).not.toContain('is-unsure');
    expect(count(unsure, 'class="uq"')).toBe(1);
  });

  it('a figure that cannot be right carries no query mark', () => {
    const html = member({ width: '90', boxed: new Set(['f-columnX']) });
    expect(count(html, 'class="uq"')).toBe(0);
  });

  it('the figures are left behind the line on a reading', () => {
    const html = member({ reveal: true });
    expect(inputOf(html, 'f-columnX')).toContain('a-appear');
    expect(inputOf(html, 'f-columnX')).toMatch(/--d:\s*calc/);
  });

  it('in Hindi', () => {
    expect(inputOf(member({}, 'hi'), 'f-columnX')).toContain('aria-label="कॉलम की चौड़ाई"');
    expect(member({ kind: 'beam' }, 'hi')).toContain('<h2 class="t-title">बीम</h2>');
  });
});

describe('BarFigures', () => {
  it('the main bars are four figures', () => {
    const html = bars();
    expect(html).toContain('<div class="bars" role="group" aria-label="Column main bars"');
    const all = inputs(html);
    expect(all).toHaveLength(4);
    const want: [number, string, string][] = [
      [0, '4', 'Corner bars, number'],
      [1, '16', 'Corner bars, diameter'],
      [2, '4', 'Middle bars, number'],
      [3, '12', 'Middle bars, diameter'],
    ];
    for (const [i, value, name] of want) {
      const input = inputOf(html, `f-columnBars-${i}`);
      expect(input).toContain('class="figf sm"');
      expect(input).toContain(`value="${value}"`);
      expect(input).toContain(`aria-label="${name}"`);
    }
    const signs = [...html.matchAll(/<span class="fig[^"]*">([^<]*)<\/span>/g)].map((m) => m[1]);
    expect(signs).toEqual(['×', '⌀', '+', '×', '⌀']);
    expect(html.indexOf('f-columnBars-0')).toBeLessThan(html.indexOf('×'));
    expect(html.indexOf('f-columnBars-3')).toBeGreaterThan(html.lastIndexOf('+'));
    expect(html).not.toContain('nos.');
    expect(html).not.toContain('mm');
  });

  it('one pair, no pair', () => {
    const one = bars({ text: '8 nos. 20 mm' });
    const vals = [0, 1, 2, 3].map((i) => /value="([^"]*)"/.exec(inputOf(one, `f-columnBars-${i}`))?.[1]);
    expect(vals).toEqual(['8', '20', '', '']);
    const none = bars({ text: '' });
    expect(inputs(none)).toHaveLength(4);
    for (let i = 0; i < 4; i++) expect(inputOf(none, `f-columnBars-${i}`)).toContain('value=""');
    expect(none).not.toContain('is-wrong');
  });

  it('bars in other words are shown as written', () => {
    const html = bars({ text: '8-16 dia' });
    expect(count(html, '<input class="fld"')).toBe(1);
    expect(inputs(html)).toHaveLength(1);
    const input = inputOf(html, 'f-columnBars');
    expect(input).toContain('value="8-16 dia"');
    expect(input).toContain('aria-label="Column main bars"');
    expect(html).not.toContain('figf');
  });

  it('unsure bars carry one query mark', () => {
    const html = bars({ boxed: new Set(['f-columnBars-0', 'f-columnBars-1', 'f-columnBars-2', 'f-columnBars-3']) });
    expect(count(html, 'is-unsure')).toBe(4);
    expect(count(html, 'class="uq"')).toBe(1);
    const words = bars({ text: '8-16 dia', boxed: new Set(['f-columnBars']) });
    expect(count(words, 'class="uq"')).toBe(1);
    expect(words).toContain('aria-describedby="np-chk"');
  });

  it('an impossible figure is struck', () => {
    expect(inputOf(bars({ text: '' }), 'f-columnBars-0')).not.toContain('is-wrong');
    expect(inputOf(bars({ text: '0 nos. 16 mm' }), 'f-columnBars-0')).toContain('is-wrong');
    expect(inputOf(bars({ text: '0 nos. 16 mm' }), 'f-columnBars-1')).not.toContain('is-wrong');
  });

  it('in Hindi', () => {
    const html = bars({}, 'hi');
    expect(html).toContain('aria-label="कॉलम के मुख्य सरिये"');
    expect(html).toContain('कोने के सरिये, संख्या');
    expect(html).toContain('बीच के सरिये, व्यास');
  });
});

describe('looking', () => {
  it('writes the page for a look when DRAW_SHOT_DIR is set', () => {
    const markup = render(
      createElement(
        'div',
        { className: 's8 page go' },
        createElement(
          'section',
          { className: 'panel' },
          createElement('section', { className: 'view v-mem' }, createElement(BarFigures, barProps())),
          createElement(
            'div',
            { className: 'mems' },
            createElement(FiguredMember, memberProps({ bars: 8 })),
            createElement(FiguredMember, memberProps({ kind: 'beam' })),
          ),
        ),
      ),
    );
    shotPage('members', markup, ['web/src/ui/draw/hatch.css', 'web/src/ui/draw/figures.css', 'web/src/ui/setup/new-project.css']);
    expect(markup).toContain('class="mems"');
  });
});
