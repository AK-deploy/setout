import { describe, expect, it } from 'vitest';
import { type DrawingReading, FIELD_KEYS, FIELD_LABEL, type FieldKey, type ReadField, type Trust } from '../../../../shared/reading';
import { MM_FIELDS, ROW_ORDER, bayNumbers, chainOf, droppedChars, gridEnds, isClean, needed, readerRows } from './reader';

const f = (key: FieldKey, value: string, readAs: string, trust: Trust, extra: Partial<ReadField> = {}): ReadField => ({ key, label: FIELD_LABEL[key], value, readAs, trust, ...extra });

const clean: DrawingReading = {
  title: 'Shanti Residency · Block A',
  units: 'mm',
  fields: [
    f('baysX', '3600, 4200, 3600', '3600 · 4200 · 3600', 'checked', { note: 'The bays add up to the overall 11400 mm printed on the drawing.', overallMm: 11400 }),
    f('baysZ', '4000, 4500', '4000 · 4500', 'checked', { note: 'The bays add up to the overall 8500 mm printed on the drawing.', overallMm: 8500 }),
    f('storeyHeight', '3000', '3000', 'read'),
    f('plinth', '450', '+450', 'read'),
    f('columnX', '230', '230', 'read'),
    f('columnZ', '450', '450', 'read'),
    f('beamWidth', '230', '230', 'read'),
    f('beamDepth', '450', '450', 'read'),
    f('slab', '125', '125 thick', 'read'),
    f('storeys', '4', 'G+3 (4 storeys)', 'read'),
    f('concreteGrade', 'M25', 'M25', 'read'),
    f('steelGrade', 'Fe 500D', 'Fe 500D', 'read'),
    f('columnBars', '4 nos. 16 mm + 4 nos. 12 mm', '4 nos. 16 mm + 4 nos. 12 mm', 'read'),
  ],
  missing: [],
  notes: [],
  needsReview: false,
};

const mixed: DrawingReading = {
  title: 'Shanti Residency · Block A',
  units: 'unknown',
  fields: [
    f('baysX', '3600, 4200', '3600 · 4200', 'unsure', { note: 'The bays add up to 7800 mm but the drawing gives 11400 mm overall. A bay was misread or missed.', overallMm: 11400 }),
    f('baysZ', '4000, 4500', '4000 · 4500', 'read', { note: 'No overall dimension was found to check the bays against.' }),
    f('storeyHeight', '3000', '3000', 'unsure', { note: 'The model reported 3300 but the text it read says 3000. The text is used; check it.', said: 3300 }),
    f('plinth', '450', '+450', 'read'),
    f('columnX', '230', '230', 'read'),
    f('columnZ', '450', '450', 'read'),
    f('beamWidth', '230', '230', 'read'),
    f('beamDepth', '450', '450', 'read'),
    f('storeys', '4', 'G+3 (4 storeys)', 'read'),
    f('concreteGrade', 'M25', 'M25', 'read'),
    f('steelGrade', 'Fe 500', 'Fe 500D', 'unsure', { note: 'Check this against the schedule on the drawing.' }),
    f('columnBars', '4 nos. 16 mm + 4 nos. 12 mm', '4 nos. 16 mm + 4 nos. 12 mm', 'read'),
  ],
  missing: ['slab'],
  notes: ['The drawing does not say what its units are. Lengths were read as millimetres unless written otherwise.', 'The model could not read: slab thickness is smudged'],
  needsReview: true,
};

const keys = (rows: { key: FieldKey }[]) => rows.map((r) => r.key);
const fieldOf = (r: DrawingReading, key: FieldKey): ReadField => {
  const found = r.fields.find((x) => x.key === key);
  if (!found) throw new Error(key);
  return found;
};

describe('the rows', () => {
  it('lists every field once, nine of them in millimetres', () => {
    expect([...ROW_ORDER].sort()).toEqual([...FIELD_KEYS].sort());
    expect(MM_FIELDS.size).toBe(9);
    expect(MM_FIELDS.has('slab')).toBe(true);
    expect(MM_FIELDS.has('storeys')).toBe(false);
  });

  it('sorts the rows as the screen shows them', () => {
    const m = readerRows(mixed);
    expect(keys(m.loud)).toEqual(['baysX', 'storeyHeight', 'steelGrade']);
    expect(keys(m.none)).toEqual(['slab']);
    expect(m.checked).toEqual([]);
    expect(keys(m.read)).toEqual(['baysZ', 'plinth', 'columnX', 'columnZ', 'beamWidth', 'beamDepth', 'storeys', 'concreteGrade', 'columnBars']);
    expect(m.form).toEqual([]);
    expect(m.loud.every((r) => r.kind === 'loud' && r.field)).toBe(true);
    expect(m.read.every((r) => r.kind === 'quiet')).toBe(true);

    const c = readerRows(clean);
    expect(keys(c.checked)).toEqual(['baysX', 'baysZ']);
    expect(c.read).toHaveLength(11);
    expect(c.loud).toEqual([]);
    expect(c.none).toEqual([]);

    for (const none of [readerRows(undefined), readerRows({ ...clean, fields: [], missing: [...FIELD_KEYS] })]) {
      expect(keys(none.form)).toEqual([...ROW_ORDER]);
      expect(none.form.every((r) => r.kind === 'form' && !r.field)).toBe(true);
      expect(none.loud.length + none.none.length + none.checked.length + none.read.length).toBe(0);
    }
  });
});

describe('the chain is numbers', () => {
  it('gives the bays, the sum and what the sheet prints', () => {
    const c = chainOf(fieldOf(mixed, 'baysX'));
    expect(c).toMatchObject({ bays: [3600, 4200], overall: 11400, sum: 7800, gap: 3600 });
    expect(c?.sameWithin).toBeCloseTo(22.8, 6);
    expect(chainOf(fieldOf(clean, 'baysZ'))).toMatchObject({ bays: [4000, 4500], overall: 8500, sum: 8500, gap: 0 });
  });

  it('has no overall to compare with when the sheet gave none', () => {
    expect(chainOf(fieldOf(mixed, 'baysZ'))).toEqual({ bays: [4000, 4500], sum: 8500, gap: 0, sameWithin: 0 });
  });

  it('is only for the two bay fields', () => {
    expect(chainOf(fieldOf(mixed, 'storeyHeight'))).toBeUndefined();
    expect(chainOf({ ...fieldOf(mixed, 'baysX'), value: '' })).toBeUndefined();
  });

  it('reads a list of whole positive numbers or nothing', () => {
    expect(bayNumbers('3600, 4200')).toEqual([3600, 4200]);
    expect(bayNumbers('3600;4200 3600')).toEqual([3600, 4200, 3600]);
    expect(bayNumbers('3600, x')).toEqual([]);
    expect(bayNumbers('')).toEqual([]);
    expect(bayNumbers('3600, 0')).toEqual([]);
    expect(bayNumbers('36.5')).toEqual([]);
  });
});

describe('the dropped character', () => {
  it('names what the value left out of the quote', () => {
    expect(droppedChars(fieldOf(mixed, 'steelGrade'))).toEqual({ kept: 'Fe 500', dropped: 'D' });
    expect(droppedChars(fieldOf(clean, 'steelGrade'))).toBeUndefined();
    expect(droppedChars(fieldOf(mixed, 'storeyHeight'))).toBeUndefined();
  });
});

describe('how many still need the person', () => {
  const values = (over: Partial<Record<FieldKey, string>>): Record<FieldKey, string> => {
    const out = Object.fromEntries(mixed.fields.map((x) => [x.key, x.value])) as Record<FieldKey, string>;
    return { ...out, slab: '', ...over };
  };

  it('counts the unconfirmed loud rows and the empty rows', () => {
    const rows = readerRows(mixed);
    expect(needed(rows, values({}), new Set())).toEqual(['baysX', 'storeyHeight', 'steelGrade', 'slab']);
    expect(needed(rows, values({ slab: '125' }), new Set<FieldKey>(['baysX']))).toEqual(['storeyHeight', 'steelGrade']);
    expect(needed(rows, values({ slab: '  ' }), new Set<FieldKey>(['baysX']))).toHaveLength(3);
  });

  it('knows a clean reading', () => {
    expect(isClean(clean)).toBe(true);
    expect(isClean(mixed)).toBe(false);
    const noOverall: DrawingReading = { ...clean, fields: clean.fields.map((x) => (x.key === 'baysX' || x.key === 'baysZ' ? { ...x, trust: 'read' as const } : x)) };
    expect(isClean(noOverall)).toBe(false);
  });
});

describe("the grid's ends", () => {
  it('gives the last number and the last letter', () => {
    expect(gridEnds('3600, 4200, 3600', '4000, 4500')).toEqual({ lastNumber: 4, lastLetter: 'C' });
    expect(gridEnds('', '4000')).toEqual({ lastLetter: 'B' });
    expect(gridEnds('3600', 'x')).toEqual({ lastNumber: 2 });
  });
});
