import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { shotPage } from '../draw/testing/shot';
import { PlateCompare } from './PlateCompare';
import { compareOf, orderOf } from './compare-view';
import { SAMPLE } from './testing/checks';

function render(node: ReactElement, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

const drawn = (check: Parameters<typeof PlateCompare>[0]['check'], lang: UiLanguage = 'en') => render(h(PlateCompare, { check }), lang);
const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;

describe('compareOf, a unit that was named', () => {
  it('holds the serial against the order line', () => {
    expect(compareOf(SAMPLE.right)).toEqual([
      {
        model: 'WC-350-A',
        text: 'K24-07729',
        diff: [],
        hidden: [],
        lines: [{ order: 'PO 1045', line: 2, text: 'K24-07729', diff: [], match: true }],
      },
    ]);
  });
  it('holds a unit planned elsewhere against its own line', () => {
    const [g] = compareOf(SAMPLE.elsewhere);
    expect(g?.text).toBe('K24-07731');
    expect(g?.lines).toEqual([{ order: 'PO 1045', line: 3, text: 'K24-07731', diff: [], match: true }]);
  });
  it('states the plate half when the place cannot be stated', () => {
    expect(compareOf(SAMPLE.noSheet)).toEqual(compareOf(SAMPLE.right));
  });
});

describe('on no order: the nearest lines, the one character boxed', () => {
  it('has one group and two lines, each differing at the 8th cell', () => {
    const groups = compareOf(SAMPLE.noOrder);
    expect(groups).toHaveLength(1);
    const g = groups[0]!;
    expect(g.text).toBe('WC-350-B');
    expect(g.diff).toEqual([7]);
    expect('model' in g).toBe(false);
    expect(g.lines).toEqual([
      { order: 'PO 1045', line: 2, text: 'WC-350-A', diff: [7], match: false },
      { order: 'PO 1045', line: 3, text: 'WC-350-A', diff: [7], match: false },
    ]);
  });
});

describe('a plate that could not be read: one covered cell, nothing matched', () => {
  it('covers one cell and matches nothing', () => {
    expect(compareOf(SAMPLE.hidden)).toEqual([
      {
        model: 'WC-350-A',
        text: 'K24-0 ',
        hidden: [5],
        diff: [],
        lines: [{ order: 'PO 1045', line: 2, text: 'K24-07729', diff: [] }],
      },
    ]);
    expect('match' in compareOf(SAMPLE.hidden)[0]!.lines[0]!).toBe(false);
  });
  it('holds the model alone when only the model was read', () => {
    const [g] = compareOf(SAMPLE.glare);
    expect(g?.text).toBe('WC-350-A');
    expect(g?.hidden).toEqual([]);
    expect(g?.lines).toHaveLength(1);
    expect(g?.lines[0]?.text).toBe('WC-350-A');
    expect(g?.lines[0]?.match).toBeUndefined();
  });
  it('holds nothing when nothing was read', () => {
    expect(compareOf(SAMPLE.noPlate)).toEqual([]);
    expect(compareOf(SAMPLE.pad)).toEqual([]);
    expect(compareOf(SAMPLE.noModel)).toEqual([]);
  });
});

describe('orderOf', () => {
  it('splits an order line id', () => {
    expect(orderOf('PO 1045 line 2')).toEqual({ order: 'PO 1045', line: 2 });
    expect(orderOf('X-9')).toEqual({ order: 'X-9' });
  });
});

describe('the drawing', () => {
  it('draws the right unit in order', () => {
    const s = drawn(SAMPLE.right);
    const at = (needle: string | RegExp, from = 0) => {
      const i = typeof needle === 'string' ? s.indexOf(needle, from) : from + s.slice(from).search(needle);
      expect(i).toBeGreaterThanOrEqual(from);
      return i;
    };
    let i = at('aria-label="Plate"');
    i = at('<span class="fig">WC-350-A</span>', i);
    i = at('aria-label="K 2 4 - 0 7 7 2 9"', i);
    i = at(/class="cmp"[^>]*aria-hidden="true"|aria-hidden="true"[^>]*class="cmp"/, i);
    i = at('aria-label="Order line"', i);
    i = at('<span class="fig">PO 1045</span>', i);
    i = at('<span class="fig">line 2</span>', i);
    i = at('aria-label="K 2 4 - 0 7 7 2 9"', i);
    i = at('class="pv-e"', i);
    expect(s.slice(i)).toContain('aria-label="matches"');
    expect(count(s, /aria-label="matches"/g)).toBe(1);
    expect(s).toContain('class="chars"');
  });
  it('writes the line in Hindi', () => {
    expect(drawn(SAMPLE.right, 'hi')).toContain('लाइन 2');
  });
  it('draws no order with two crosses and three boxed cells and one cross in the ticks', () => {
    const s = drawn(SAMPLE.noOrder);
    expect(count(s, /aria-label="does not match"/g)).toBe(2);
    expect(count(s, /class="is-diff">[^<]/g)).toBe(3);
    expect(count(s, /class="is-diff"><\/i>/g)).toBe(1);
  });
  it('draws a covered cell in the strip and in the ticks and no end mark', () => {
    const s = drawn(SAMPLE.hidden);
    expect(count(s, /class="is-hid"/g)).toBe(2);
    expect(s).not.toContain('pv-e');
  });
  it('draws nothing for no plate', () => {
    expect(drawn(SAMPLE.noPlate)).toBe('');
  });
  it('writes no row head and no sentence', () => {
    for (const c of [SAMPLE.right, SAMPLE.noOrder, SAMPLE.hidden]) {
      const s = drawn(c);
      for (const w of ['Serial read', 'Model read', 'Nearest order lines', 'differs at']) expect(s).not.toContain(w);
    }
  });
  it('writes a still page', () => {
    const page = (c: typeof SAMPLE.right) => `<div class="page s7 go">${drawn(c)}</div>`;
    shotPage('compare', [SAMPLE.right, SAMPLE.noOrder, SAMPLE.hidden].map(page).join(''), ['web/src/styles/system.css', 'web/src/ui/unit/answer.css']);
  });
});
