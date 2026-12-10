import { describe, expect, it } from 'vitest';
import { type DrawingReading, FIELD_KEYS, FIELD_LABEL, type FieldKey, type Trust } from '../../../../shared/reading';
import { BLANK_FORM, type SpecForm } from '../../lib/specForm';
import { REVEAL_MS, barDelay, boxed, drawingBlock, figId, figuresOf, flagsOf, keyOfFig, memberDelay, memberKey, planDelay, sectionDelay, touch } from './figures';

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

const reading = (over: Partial<Record<FieldKey, Trust>> = {}, values: Partial<Record<FieldKey, string>> = {}, missing: FieldKey[] = []): DrawingReading => ({
  title: 'Shanti Residency · Block A',
  units: 'mm',
  fields: FIELD_KEYS.filter((key) => !missing.includes(key)).map((key) => {
    const value = values[key] ?? SAMPLE_VALUES[key];
    return { key, label: FIELD_LABEL[key], value, readAs: value, trust: over[key] ?? 'read' };
  }),
  missing,
  notes: [],
  needsReview: false,
});

const none = new Set<string>();
const noneKeys = new Set<FieldKey>();

describe('ids', () => {
  it('names a figure by its value and place', () => {
    expect(figId('slab')).toBe('f-slab');
    expect(figId('baysX', 2)).toBe('f-baysX-2');
    expect(keyOfFig('f-baysX-2')).toBe('baysX');
    expect(keyOfFig('f-columnBars-3')).toBe('columnBars');
    expect(keyOfFig('f-slab')).toBe('slab');
  });
});

describe('the figures of a value', () => {
  it('has one a bay, four bars, or one', () => {
    expect(figuresOf('baysX', complete)).toEqual([
      { id: 'f-baysX-0', value: '3600' },
      { id: 'f-baysX-1', value: '4200' },
      { id: 'f-baysX-2', value: '3600' },
    ]);
    expect(figuresOf('columnBars', complete).map((f) => [f.id, f.value])).toEqual([
      ['f-columnBars-0', '4'],
      ['f-columnBars-1', '16'],
      ['f-columnBars-2', '4'],
      ['f-columnBars-3', '12'],
    ]);
    expect(figuresOf('columnBars', { ...complete, columnBars: '8-16 dia' })).toEqual([{ id: 'f-columnBars', value: '8-16 dia' }]);
    expect(figuresOf('slab', complete)).toEqual([{ id: 'f-slab', value: '125' }]);
    expect(figuresOf('baysX', BLANK_FORM)).toEqual([{ id: 'f-baysX-0', value: '' }]);
  });
});

describe('a value the reader was unsure of is boxed on every figure until each is touched', () => {
  const r = reading({ baysZ: 'unsure' });
  it('boxes each figure of the string', () => {
    expect(boxed(r, complete, noneKeys, none)).toEqual(new Set(['f-baysZ-0', 'f-baysZ-1']));
    expect(boxed(r, complete, noneKeys, new Set(['f-baysZ-0']))).toEqual(new Set(['f-baysZ-1']));
    expect(boxed(r, complete, new Set<FieldKey>(['baysZ']), none).size).toBe(0);
  });
  it('confirms the value on its last figure', () => {
    const first = touch('f-baysZ-0', r, complete, noneKeys, none);
    expect([...first.touched]).toEqual(['f-baysZ-0']);
    expect(first.confirm).toBeUndefined();
    expect(touch('f-baysZ-1', r, complete, noneKeys, new Set(['f-baysZ-0'])).confirm).toBe('baysZ');
  });
  it('confirms nothing for a value that was read', () => {
    expect(touch('f-baysX-0', r, complete, noneKeys, none).confirm).toBeUndefined();
    expect(touch('f-slab', r, complete, noneKeys, none).confirm).toBeUndefined();
  });
});

describe('a value the drawing did not give is boxed while it is empty', () => {
  it('boxes the empty figures', () => {
    const r = reading({}, {}, ['slab', 'storeys']);
    expect(boxed(r, { ...complete, slab: '', storeys: '' }, noneKeys, none)).toEqual(new Set(['f-slab', 'f-storeys']));
    expect(boxed(r, { ...complete, slab: '125', storeys: '4' }, noneKeys, none).size).toBe(0);
  });
  it('does not box the empty second pair of bars', () => {
    const r = reading({}, {}, ['columnBars']);
    expect(boxed(r, { ...complete, columnBars: '4 nos. 16 mm' }, noneKeys, none).size).toBe(0);
    expect(boxed(r, { ...complete, columnBars: '' }, noneKeys, none)).toEqual(new Set(['f-columnBars-0', 'f-columnBars-1', 'f-columnBars-2', 'f-columnBars-3']));
  });
});

describe('no reading boxes nothing', () => {
  it('is empty', () => {
    expect(boxed(undefined, BLANK_FORM, noneKeys, none).size).toBe(0);
  });
});

describe('what keeps the drawing from being left', () => {
  it('names the first figure that is empty, wrong or boxed', () => {
    expect(drawingBlock(BLANK_FORM, none)).toBe('f-baysX-0');
    expect(drawingBlock(complete, none)).toBeUndefined();
    expect(drawingBlock({ ...complete, slab: '' }, none)).toBe('f-slab');
    expect(drawingBlock({ ...complete, baysZ: '4000, 900' }, none)).toBe('f-baysZ-1');
    expect(drawingBlock({ ...complete, baysX: '3600, -, 3600' }, none)).toBe('f-baysX-1');
    expect(drawingBlock({ ...complete, concreteGrade: '' }, none)).toBe('f-concreteGrade');
    expect(drawingBlock({ ...complete, columnBars: '' }, none)).toBe('f-columnBars-0');
    expect(drawingBlock({ ...complete, columnBars: '8-16 dia' }, none)).toBeUndefined();
    expect(drawingBlock({ ...complete, storeys: '' }, none)).toBeUndefined();
    expect(drawingBlock(complete, new Set(['f-plinth']))).toBe('f-plinth');
  });
});

describe('flags, members, delays', () => {
  it('names the sheets and the member figures', () => {
    expect(flagsOf([{ node: 'C1', face: 'south', height: 1.3 }, { node: 'A4', face: 'south', height: 1.3 }])).toEqual({ C1: 'P1', A4: 'P2' });
    expect(memberKey('column', 'depth')).toBe('columnZ');
    expect(memberKey('beam', 'width')).toBe('beamWidth');
  });
  it('gives each figure its delay', () => {
    expect(planDelay({ key: 'baysX', index: 2, top: 7 })).toBe('390ms');
    expect(planDelay({ key: 'baysZ', index: 0, top: 50 })).toBe('700ms');
    expect(sectionDelay(40)).toBe('calc(var(--sd) + 590ms)');
    expect(memberDelay(1, 'depth')).toBe('calc(var(--sd) + 1510ms)');
    expect(barDelay(3)).toBe('calc(var(--sd) + 1670ms)');
  });
  it('keeps every delay inside the reveal', () => {
    const ms = [planDelay({ key: 'baysX', index: 11, top: 0 }), planDelay({ key: 'baysZ', top: 100 }), sectionDelay(100), memberDelay(1, 'depth'), barDelay(3)].map((d) => Number(/(\d+)ms\)?$/.exec(d)?.[1]));
    for (const n of ms) expect(n).toBeLessThan(2800);
    expect(REVEAL_MS).toBe(3000);
  });
});
