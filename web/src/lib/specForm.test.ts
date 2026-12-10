import { describe, expect, it } from 'vitest';
import { type DrawingReading, FIELD_KEYS, FIELD_LABEL, type FieldKey, type ReadField } from '../../../shared/reading';
import { validateSpec } from '../../../shared/frame';
import { ROW_ORDER } from '../ui/setup/reader';
import {
  BLANK_FORM,
  CONCRETE_GRADES,
  DRAFT_KEY,
  FIGURE_RANGE,
  MAX_BAYS,
  NO_BARS,
  STEEL_GRADES,
  type SpecForm,
  UNWRITTEN,
  addBay,
  asDrawn,
  barsFigures,
  barsGap,
  barsText,
  barsTotal,
  bayFigures,
  baysText,
  countWrong,
  figureWrong,
  formOfReading,
  gapsOf,
  gradeCells,
  gradeOf,
  parseBays,
  removeBay,
  saveBlock,
  storeysDrawn,
  toSpec,
} from './specForm';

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

describe('the main bars as four figures', () => {
  it('reads the stored text as four figures', () => {
    expect(barsFigures(SAMPLE_VALUES.columnBars)).toEqual(['4', '16', '4', '12']);
    expect(barsFigures('8 nos. 20 mm')).toEqual(['8', '20', '', '']);
    expect(barsFigures(' 4 NOS 16mm+4 no. 12 mm ')).toEqual(['4', '16', '4', '12']);
    expect(barsFigures('')).toEqual(NO_BARS);
  });

  it('leaves any other words as written', () => {
    expect(barsFigures('8-16 dia')).toBeUndefined();
    expect(barsFigures('eight bars')).toBeUndefined();
    expect(barsFigures('4 nos. 16 mm + 4 nos. 12 mm + 2 nos. 10 mm')).toBeUndefined();
  });

  it('writes the four figures as the product stores them', () => {
    expect(barsText(['4', '16', '4', '12'])).toBe(SAMPLE_VALUES.columnBars);
    expect(barsText(['8', '20', '', ''])).toBe('8 nos. 20 mm');
    const unwritten: (readonly [string, string, string, string])[] = [
      ['4', '', '', ''],
      ['4', '16', '4', ''],
      ['0', '16', '', ''],
      ['', '', '4', '12'],
      ['4', 'x', '', ''],
      NO_BARS,
    ];
    for (const f of unwritten) expect(barsText(f)).toBe('');
  });

  it('names the first figure that keeps the bars from being written', () => {
    const gaps = [
      ['4', '', '', ''],
      ['4', '16', '4', ''],
      ['0', '16', '', ''],
      ['', '', '4', '12'],
      ['4', 'x', '', ''],
      NO_BARS,
    ] as const;
    expect(gaps.map((f) => barsGap(f))).toEqual([1, 3, 0, 0, 1, 0]);
    expect(barsGap(['4', '16', '4', '12'])).toBeUndefined();
  });

  it('counts the bars of a complete line', () => {
    expect(barsTotal('4 nos. 16 mm + 4 nos. 12 mm')).toBe(8);
    expect(barsTotal('8 nos. 20 mm')).toBe(8);
    expect(barsTotal('')).toBeUndefined();
    expect(barsTotal('8-16 dia')).toBeUndefined();
  });
});

describe('a grade is one of the cells, or what the drawing says', () => {
  it('has the two lists', () => {
    expect([...CONCRETE_GRADES]).toEqual(['M20', 'M25', 'M30', 'M35']);
    expect([...STEEL_GRADES]).toEqual(['Fe 415', 'Fe 500', 'Fe 500D']);
  });

  it('finds the cell that says the same', () => {
    expect(gradeOf(CONCRETE_GRADES, 'm 25')).toBe('M25');
    expect(gradeOf(STEEL_GRADES, 'Fe500D')).toBe('Fe 500D');
    expect(gradeOf(STEEL_GRADES, 'Fe 500')).toBe('Fe 500');
    expect(gradeOf(CONCRETE_GRADES, '')).toBeUndefined();
    expect(gradeOf(CONCRETE_GRADES, 'M40')).toBeUndefined();
  });

  it('keeps a grade the list does not have as one more cell', () => {
    expect(gradeCells(CONCRETE_GRADES, 'M40')).toEqual(['M20', 'M25', 'M30', 'M35', 'M40']);
    expect(gradeCells(CONCRETE_GRADES, 'M25')).toEqual([...CONCRETE_GRADES]);
    expect(gradeCells(CONCRETE_GRADES, '  ')).toEqual([...CONCRETE_GRADES]);
    expect(gradeCells(STEEL_GRADES, 'Fe 550').at(-1)).toBe('Fe 550');
  });
});

describe('a bay string as figures', () => {
  it('reads a string as one figure a bay', () => {
    expect(bayFigures('3600, 4200, 3600')).toEqual(['3600', '4200', '3600']);
    expect(bayFigures('3600 4200;3600')).toEqual(['3600', '4200', '3600']);
    expect(bayFigures('')).toEqual(['']);
    expect(bayFigures('3600, -, 3600')).toEqual(['3600', '', '3600']);
  });

  it('writes the figures back as the form keeps them', () => {
    expect(baysText(['3600', '4200'])).toBe('3600, 4200');
    expect(baysText([''])).toBe('');
    expect(baysText(['', ''])).toBe('-, -');
    expect(baysText(['36 00', ''])).toBe('3600, -');
  });

  it('adds a bay with no figure and takes the last one off', () => {
    expect(addBay('3600')).toBe('3600, -');
    expect(addBay('')).toBe('-, -');
    const twelve = Array.from({ length: MAX_BAYS }, () => '3600').join(', ');
    expect(MAX_BAYS).toBe(12);
    expect(addBay(twelve)).toBe(twelve);
    expect(removeBay('3600, 4200')).toBe('3600');
    expect(removeBay('3600')).toBe('3600');
    expect(removeBay('-, -')).toBe('');
  });

  it('never builds a plan with an unwritten bay', () => {
    expect(UNWRITTEN).toBe('-');
    expect(() => parseBays('3600, -', 'x')).toThrow();
    expect(gapsOf({ ...complete, baysX: '3600, -' })).toEqual(['baysX']);
    expect(gapsOf(complete)).toEqual([]);
  });
});

describe('the storey count is the one the section draws', () => {
  it('draws one storey when the count is not a whole number from 1 to 8', () => {
    expect(storeysDrawn(BLANK_FORM)).toBe(1);
    expect(storeysDrawn({ storeys: '4' })).toBe(4);
    for (const bad of ['0', '9', '2.5', 'x']) expect(storeysDrawn({ storeys: bad })).toBe(1);
  });

  it('saves what the drawing shows and nothing else', () => {
    const drawn = asDrawn(BLANK_FORM);
    expect(drawn.storeys).toBe('1');
    expect({ ...drawn, storeys: BLANK_FORM.storeys }).toEqual(BLANK_FORM);
    expect(asDrawn(complete)).toEqual(complete);
    expect(BLANK_FORM.storeys).toBe('');
  });
});

describe('a figure that cannot be right', () => {
  it('knows a written figure that cannot be right, and leaves an empty one alone', () => {
    expect(figureWrong('bay', '')).toBe(false);
    expect(figureWrong('bay', '3600')).toBe(false);
    expect(figureWrong('bay', '900')).toBe(true);
    expect(figureWrong('bay', '36x')).toBe(true);
    expect(figureWrong('bay', '3600.5')).toBe(true);
    expect(figureWrong('plinth', '0')).toBe(false);
    expect(figureWrong('slab', '99')).toBe(true);
  });

  it('knows a count that cannot be right', () => {
    expect(countWrong('', 0, 4)).toBe(false);
    expect(countWrong('4', 0, 4)).toBe(false);
    expect(countWrong('5', 0, 4)).toBe(true);
    expect(countWrong('x', 0, 4)).toBe(true);
  });

  it('the limits are those of validateSpec', () => {
    const base = toSpec(complete);
    const withValue = (kind: keyof typeof FIGURE_RANGE, metres: number) => {
      const s = structuredClone(base);
      if (kind === 'bay') s.baysX[0] = metres;
      else if (kind === 'storeyHeight') s.storeyHeights = s.storeyHeights.map(() => metres);
      else if (kind === 'plinth') s.plinth = metres;
      else if (kind === 'columnX') s.column.x = metres;
      else if (kind === 'columnZ') s.column.z = metres;
      else if (kind === 'beamWidth') s.beam.width = metres;
      else if (kind === 'beamDepth') s.beam.depth = metres;
      else s.slabThickness = metres;
      return s;
    };
    for (const kind of Object.keys(FIGURE_RANGE) as (keyof typeof FIGURE_RANGE)[]) {
      const [least, most] = FIGURE_RANGE[kind];
      expect(() => validateSpec(withValue(kind, least / 1000)), `${kind} least`).not.toThrow();
      expect(() => validateSpec(withValue(kind, most / 1000)), `${kind} most`).not.toThrow();
      expect(() => validateSpec(withValue(kind, (least - 1) / 1000)), `${kind} below`).toThrow();
      expect(() => validateSpec(withValue(kind, (most + 1) / 1000)), `${kind} above`).toThrow();
    }
  });
});
