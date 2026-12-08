import { describe, expect, it } from 'vitest';
import { type DrawingReading, FIELD_KEYS, FIELD_LABEL, type FieldKey, type ReadField } from '../../../shared/reading';
import { ROW_ORDER } from '../ui/setup/reader';
import { BLANK_FORM, DRAFT_KEY, type SpecForm, formOfReading, gapsOf, saveBlock, toSpec } from './specForm';

const SAMPLE_VALUES: Record<FieldKey, string> = {
  baysX: '3600, 4200, 3600',
  baysZ: '4000, 4500',
  storeys: '4',
  storeyHeight: '3000',
  plinth: '450',
  columnX: '230',
  columnZ: '450',
  beamWidth: '230',
  beamDepth: '450',
  slab: '125',
  concreteGrade: 'M25',
  steelGrade: 'Fe 500D',
  columnBars: '4 nos. 16 mm + 4 nos. 12 mm',
};

const complete: SpecForm = {
  ...BLANK_FORM,
  ...SAMPLE_VALUES,
  name: 'Shanti Residency Block A',
  place: 'Baner, Pune',
  castStoreys: '2',
  brickworkStoreys: '1',
  columnsAbove: true,
  edgeProtection: 'yes',
  scaffold: 'left',
  anchors: [{ node: 'C1', face: 'south', height: 1.3 }],
};

const field = (key: FieldKey, value: string): ReadField => ({ key, label: FIELD_LABEL[key], value, readAs: value, trust: 'read' });

describe('the form starts blank', () => {
  it('holds none of the thirteen values, no sheet and no fact', () => {
    for (const key of FIELD_KEYS) expect(BLANK_FORM[key]).toBe('');
    expect(BLANK_FORM.name).toBe('');
    expect(BLANK_FORM.place).toBe('');
    expect(BLANK_FORM.castStoreys).toBe('');
    expect(BLANK_FORM.brickworkStoreys).toBe('');
    expect(BLANK_FORM.columnsAbove).toBe(false);
    expect(BLANK_FORM.edgeProtection).toBe('');
    expect(BLANK_FORM.scaffold).toBe('');
    expect(BLANK_FORM.anchors).toEqual([]);
  });

  it('has every gap, the name first and the sheets last', () => {
    const gaps = gapsOf(BLANK_FORM);
    expect(gaps[0]).toBe('name');
    expect(gaps.slice(1, 14)).toEqual([...ROW_ORDER]);
    expect(gaps.slice(14)).toEqual(['castStoreys', 'brickworkStoreys', 'edgeProtection', 'scaffold', 'anchors']);
  });

  it('keeps the draft of this page apart from the old one', () => {
    expect(DRAFT_KEY).toBe('draftProject2');
  });
});

describe('nothing is filled from the sample', () => {
  it('has no gap when the sample values, a name, the facts and one sheet are typed', () => {
    expect(gapsOf(complete)).toEqual([]);
  });

  it('takes the grades and the bars as typed and leaves the schedule lines empty', () => {
    const spec = toSpec({ ...complete, concreteGrade: ' M30 ', steelGrade: 'Fe 550', columnBars: '8 nos. 20 mm' });
    expect(spec.concreteGrade).toBe('M30');
    expect(spec.steelGrade).toBe('Fe 550');
    expect(spec.columnBars).toBe('8 nos. 20 mm');
    expect(spec.columnTies).toBe('');
    expect(spec.beamBars).toBe('');
    expect(spec.slabBars).toBe('');
    expect(spec.stage.edgeProtection).toBe(true);
    expect(spec.stage.scaffold).toBe('left');
  });

  it('says no edge protection when the form says no', () => {
    expect(toSpec({ ...complete, edgeProtection: 'no' }).stage.edgeProtection).toBe(false);
  });

  it('refuses a form with a fact still empty: that is a fault of the caller', () => {
    expect(() => toSpec({ ...complete, edgeProtection: '' })).toThrow('toSpec needs a form with no gap.');
    expect(() => toSpec({ ...complete, scaffold: '' })).toThrow('toSpec needs a form with no gap.');
  });

  it('counts a name of one letter and a blank value as gaps', () => {
    expect(gapsOf({ ...complete, name: ' A ' })).toEqual(['name']);
    expect(gapsOf({ ...complete, slab: '  ' })).toEqual(['slab']);
    expect(gapsOf({ ...complete, anchors: [] })).toEqual(['anchors']);
  });
});

describe('a reading fills what it read and nothing else', () => {
  const mixed: DrawingReading = {
    title: 'Shanti Residency · Block A',
    units: 'mm',
    fields: [field('baysX', '3600, 4200'), field('baysZ', '4000, 4500'), field('storeys', '4')],
    missing: ['slab'],
    notes: [],
    needsReview: true,
  };

  it('fills the values it holds and the name without a middle dot', () => {
    const next = formOfReading(BLANK_FORM, mixed);
    expect(next.baysX).toBe('3600, 4200');
    expect(next.baysZ).toBe('4000, 4500');
    expect(next.storeys).toBe('4');
    expect(next.slab).toBe('');
    expect(next.name).toBe('Shanti Residency Block A');
  });

  it('keeps what the person typed for a value the drawing did not give', () => {
    expect(formOfReading({ ...BLANK_FORM, slab: '125' }, mixed).slab).toBe('125');
  });

  it('keeps a name that was already typed', () => {
    expect(formOfReading({ ...BLANK_FORM, name: 'My block' }, mixed).name).toBe('My block');
  });

  it('cuts the title to 80 characters', () => {
    expect(formOfReading(BLANK_FORM, { ...mixed, title: 'x'.repeat(120) }).name).toHaveLength(80);
  });
});

describe('why the save is blocked', () => {
  it('says need while a value needs the person, before any gap', () => {
    expect(saveBlock(BLANK_FORM, ['slab'], undefined)).toEqual({ key: 'need' });
  });

  it('then names the first gap', () => {
    expect(saveBlock(BLANK_FORM, [], undefined)).toEqual({ key: 'name' });
    expect(saveBlock({ ...complete, name: 'Shanti', scaffold: '', anchors: [] }, [], undefined)).toEqual({ key: 'scaffold' });
    expect(saveBlock({ ...complete, anchors: [] }, [], 'x')).toEqual({ key: 'anchors' });
  });

  it('then says the numbers do not make a building', () => {
    expect(saveBlock(complete, [], 'Bay width must be between 1.5 and 12 m')).toEqual({ key: 'problem' });
  });

  it('lets a complete form with no problem be saved', () => {
    expect(saveBlock(complete, [], undefined)).toBeUndefined();
  });
});
