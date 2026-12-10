import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { shotPage } from '../draw/testing/shot';
import { PlannedRows } from './PlannedRows';
import { dropOffRowsOf, rowsOf, type UnitRow } from './rows';
import { SAMPLE } from './testing/checks';

function render(node: ReactElement, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

const keys = (rows: UnitRow[]) => rows.map((r) => r.key);
const by = (rows: UnitRow[], key: string): UnitRow => {
  const row = rows.find((r) => r.key === key);
  if (!row) throw new Error(`no row ${key}`);
  return row;
};

describe('right unit, right place', () => {
  const rows = rowsOf(SAMPLE.right);
  it('reads the unit, the pad, the delivery and the submittal', () => {
    expect(keys(rows)).toEqual(['unit', 'pad', 'delivery', 'submittal']);
    expect(by(rows, 'unit')).toMatchObject({ tag: 'CH-01', words: ['chiller', 'चिलर'], end: 'tick' });
    expect(by(rows, 'pad')).toMatchObject({ tag: 'P-1', words: ['Level 3', 'लेवल 3'], end: 'tick' });
    expect(by(rows, 'pad').said?.en).toBe('CH-01 on pad P-1, Level 3, as planned.');
    expect(by(rows, 'delivery')).toMatchObject({ tag: 'D-013', fig: ['12 Dec', '12 दिसंबर'], end: 'tick' });
    expect(by(rows, 'submittal')).toMatchObject({ tag: 'B', end: 'tick' });
  });
  it('ends the delivery with a tick only for the proposal drop-off confirmed', () => {
    const without = rowsOf({ ...SAMPLE.right, proposals: [] });
    expect(by(without, 'delivery').end).toBeUndefined();
    const withdrawn = rowsOf({
      ...SAMPLE.right,
      proposals: [{ kind: 'drop_off_confirmed', delivery: 'D-013', pad: 'P-1', withdrawn: { at: SAMPLE.right.createdAt, by: 'u2' } }],
    });
    expect(by(withdrawn, 'delivery').end).toBeUndefined();
  });
});

describe('right model, planned elsewhere', () => {
  const rows = rowsOf(SAMPLE.elsewhere);
  it('reads the unit, where it is, where it goes, what is needed and the proposal', () => {
    expect(keys(rows)).toEqual(['unit', 'here', 'planned', 'need', 'proposed']);
    expect(by(rows, 'unit')).toMatchObject({ tag: 'CH-02', end: 'tick' });
    expect(by(rows, 'here')).toMatchObject({ tag: 'P-1', words: ['Level 3', 'लेवल 3'], end: 'cross' });
    const goes = by(rows, 'planned');
    expect(goes).toMatchObject({ arrow: true, tag: 'P-2', words: ['Level 4', 'लेवल 4'] });
    expect(goes.end).toBeUndefined();
    expect(by(rows, 'need')).toMatchObject({ words: ['Set chillers, Level 4', 'Set chillers, Level 4'], fig: ['14 Dec', '14 दिसंबर'] });
    const proposed = by(rows, 'proposed');
    expect(proposed).toMatchObject({ tag: 'D-014', words: ['Wrong location', 'ग़लत जगह'], pen: true });
    expect(proposed.said?.en).toMatch(/^Proposed for Amber: delivery issue on D-014/);
  });
});

describe('the other states', () => {
  it('no order: the serial and the pad, no end mark', () => {
    const rows = rowsOf(SAMPLE.noOrder);
    expect(keys(rows)).toEqual(['serial', 'pad']);
    expect(by(rows, 'serial').fig).toEqual(['K24-09914', 'K24-09914']);
    expect(rows.every((r) => r.end === undefined)).toBe(true);
  });
  it('plate hidden: a tick on the pad only, the planned unit named for here', () => {
    const rows = rowsOf(SAMPLE.hidden);
    expect(keys(rows)).toEqual(['pad', 'plannedHere', 'delivery']);
    expect(rows.filter((r) => r.end).map((r) => r.key)).toEqual(['pad']);
    expect(by(rows, 'pad').end).toBe('tick');
    expect(by(rows, 'plannedHere')).toMatchObject({ tag: 'CH-01', name: ['Planned', 'यहाँ तय'] });
  });
  it('no sheet in view: the unit alone with a tick; between two pads: nothing', () => {
    const rows = rowsOf(SAMPLE.noSheet);
    expect(keys(rows)).toEqual(['unit']);
    expect(rows[0]).toMatchObject({ tag: 'CH-01', end: 'tick' });
    expect(rowsOf(SAMPLE.between)).toEqual([]);
  });
  it('a pad that was only aimed at: no end mark anywhere', () => {
    const rows = rowsOf(SAMPLE.pad);
    expect(keys(rows)).toEqual(['pad', 'plannedHere', 'delivery', 'submittal']);
    expect(by(rows, 'pad').tag).toBe('P-3');
    expect(rows.every((r) => r.end === undefined)).toBe(true);
  });
  it('a drop-off that is not free leads to its page', () => {
    const rows = rowsOf(SAMPLE.dropOff);
    expect(by(rows, 'dropoff').to).toBe('/unit/u1?show=dropoff');
  });
});

describe('the drop-off proposal', () => {
  it('reads who stands there, the delivery and the unit it is booked for', () => {
    const proposal = SAMPLE.dropOff.proposals[0];
    if (!proposal) throw new Error('the sample holds no proposal');
    const rows = dropOffRowsOf(SAMPLE.dropOff, proposal);
    expect(keys(rows)).toEqual(['unit', 'here', 'delivery', 'planned']);
    expect(by(rows, 'unit').tag).toBe('G-01');
    expect(by(rows, 'here')).toMatchObject({ tag: 'P-1', words: ['Level 3', 'लेवल 3'], end: 'cross' });
    expect(by(rows, 'delivery')).toMatchObject({ tag: 'D-013', fig: ['12 Dec', '12 दिसंबर'] });
    expect(by(rows, 'planned').tag).toBe('CH-01');
  });
});

describe('the rows as drawn', () => {
  const rows = rowsOf(SAMPLE.elsewhere);
  const strip = (markup: string) => markup.replace(/<span class="sr">.*?<\/span>/g, '');
  it('leads every row by a pictogram and names it for a screen reader', () => {
    const en = render(h(PlannedRows, { rows }));
    expect(en).toMatch(/^<dl class="rows u-rows">/);
    expect(en.match(/<dt class="lab">/g)).toHaveLength(5);
    for (const name of ['unit', 'here', 'planned', 'need', 'order']) expect(en).toContain(`pg pg-${name}`);
    for (const word of ['Unit', 'Here', 'Planned', 'Needed', 'Proposed']) expect(en).toContain(`<span class="sr">${word}</span>`);
    expect(en).toContain('class="rarr"');
    expect(en).toContain('<span class="pen">Wrong location</span>');
    expect(en).toContain('aria-label="does not match"');
    const hi = render(h(PlannedRows, { rows }), 'hi');
    for (const word of ['यूनिट', 'यहाँ', 'तय जगह', 'ज़रूरत', 'प्रस्ताव']) expect(hi).toContain(`<span class="sr">${word}</span>`);
    expect(hi).toContain('<span class="pen">ग़लत जगह</span>');
  });
  it('draws no sentence', () => {
    const drawn = strip(render(h(PlannedRows, { rows })).replace(/<svg.*?<\/svg>/g, ''));
    const text = drawn.replace(/<[^>]+>/g, ' ');
    expect(text).not.toContain('.');
    expect(text).not.toContain('Proposed for');
    expect(text).not.toContain('Needed by');
    expect(text).not.toContain('Planned here');
  });
  it('holds the sentence for a screen reader', () => {
    expect(render(h(PlannedRows, { rows }))).toContain('<span class="sr">Proposed for Amber: delivery issue on D-014');
  });
  it('draws nothing for no rows', () => {
    expect(render(h(PlannedRows, { rows: [] }))).toBe('');
  });
  it('writes a still page to look at', () => {
    const page = (check: typeof SAMPLE.right) => `<div class="page s7 go">${render(h(PlannedRows, { rows: rowsOf(check) }))}</div>`;
    const markup = page(SAMPLE.right) + page(SAMPLE.elsewhere);
    shotPage('rows', markup, ['web/src/styles/system.css', 'web/src/ui/unit/answer.css']);
    expect(markup).toContain('u-rows');
  });
});
