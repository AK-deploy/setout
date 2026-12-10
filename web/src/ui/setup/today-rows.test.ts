import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { type StageChoice, TodayRows } from './TodayRows';

const blank: StageChoice = { cast: '', brick: '', columnsAbove: false, edge: '', scaffold: '' };

function render(value: StageChoice, lang: UiLanguage = 'en', storeys = 4, place = ''): string {
  const node = h(TodayRows, { storeys, value, place, onChange: () => {}, onPlace: () => {} });
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

/** The opening tag of the element that carries this id. */
function tagOf(html: string, id: string): string {
  const m = new RegExp(`<[a-z]+[^>]*id="${id}"[^>]*>`).exec(html);
  if (!m) throw new Error(`no element with id ${id}`);
  return m[0];
}

describe('TodayRows', () => {
  it('every fact starts unchosen', () => {
    const html = render(blank);
    expect(html).toContain('<ul class="rows today" aria-label="What stands today">');
    expect(html.match(/<li/g)).toHaveLength(6);
    for (const id of ['f-castStoreys', 'f-brickworkStoreys']) {
      const tag = tagOf(html, id);
      expect(tag).toContain('figf');
      expect(tag).toContain('value=""');
    }
    expect(html).not.toContain('aria-checked="true"');
    const select = /<select[^>]*id="f-scaffold"[\s\S]*?<\/select>/.exec(html)![0];
    expect(select.match(/selected=""/g)).toHaveLength(1);
    expect(select).toContain('<option value="" selected="">');
    expect(html).not.toMatch(/<input[^>]*type="checkbox"[^>]*checked/);
    expect(html).not.toMatch(/<input[^>]*checked[^>]*type="checkbox"/);
    expect(html).not.toContain('pg-tick');
  });

  it("the rows are named with the product's words", () => {
    const html = render(blank);
    for (const word of ['Storeys cast', 'Storeys with brickwork', 'Edge protection', 'Scaffold', 'Columns of the next storey are cast']) expect(html).toContain(word);
    expect(html).toMatch(/data-v="yes"[^>]*>Up</);
    expect(html).toMatch(/data-v="no"[^>]*>None</);
    const select = /<select[^>]*id="f-scaffold"[\s\S]*?<\/select>/.exec(html)![0];
    for (const word of ['None', 'Front face', 'Left face', 'Right face', 'Rear face']) expect(select).toContain(`>${word}</option>`);
    const place = tagOf(html, 'np-place');
    expect(place).toContain('placeholder="Place"');
    expect(html).toContain('<span class="sr">Place</span>');
  });

  it('what the person chose stays', () => {
    const html = render({ cast: '2', brick: '1', columnsAbove: true, edge: 'yes', scaffold: 'left' });
    expect(tagOf(html, 'f-castStoreys')).toContain('value="2"');
    expect(tagOf(html, 'f-brickworkStoreys')).toContain('value="1"');
    expect(html).toMatch(/aria-checked="true"[^>]*data-v="yes"|data-v="yes"[^>]*aria-checked="true"/);
    expect(html).toContain('<option value="left" selected="">');
    expect(html).toMatch(/<input[^>]*type="checkbox"[^>]*checked=""|<input[^>]*checked=""[^>]*type="checkbox"/);
    expect(html.match(/pg pg-tick/g)).toHaveLength(1);
  });

  it('a count that cannot be right is struck', () => {
    expect(tagOf(render({ ...blank, cast: '5' }), 'f-castStoreys')).toContain('is-wrong');
    expect(tagOf(render({ ...blank, cast: '2', brick: '3' }), 'f-brickworkStoreys')).toContain('is-wrong');
    expect(tagOf(render({ ...blank, cast: '', brick: '4' }), 'f-brickworkStoreys')).not.toContain('is-wrong');
  });

  it('in Hindi', () => {
    const html = render(blank, 'hi');
    expect(html).toContain('aria-label="आज क्या खड़ा है"');
    for (const word of ['ढली हुई मंज़िलें', 'ईंट के काम वाली मंज़िलें', 'किनारे की रेलिंग', 'मचान', 'लगी है', 'नहीं है', 'सामने का फ़ेस']) expect(html).toContain(word);
    expect(tagOf(html, 'np-place')).toContain('placeholder="जगह"');
  });

  it('no percentage, no "of"', () => {
    const html = render(blank);
    expect(html).not.toContain(' of 4');
    expect(html).not.toContain('<small');
  });
});
