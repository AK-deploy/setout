import { describe, expect, it } from 'vitest';
import { SCOPES } from './check/marks.js';
import {
  EquipmentError,
  EquipmentSchema,
  equipmentElements,
  signedInside,
  unitFootprint,
  validateEquipment,
  type Equipment,
} from './equipment.js';
import { DEMO_SPEC } from './demo.js';
import { KIND_COLOUR, LAYERS, layerOf } from './scene/palette.js';
import { partsOf } from './scene/parts.js';
import { SpecError, bayOf, floorLevel, frameLevels, type FrameSpec } from './frame.js';
import { ELEMENT_KINDS, EQUIPMENT_KINDS, STRUCTURE_KINDS, isEquipmentKind } from './types.js';

/** A small building with bays wide enough for a unit. */
const SPEC: FrameSpec = { ...DEMO_SPEC, baysX: [8, 8], baysZ: [8, 8] };

const list = (): Equipment => ({
  rooms: [{ name: 'Plant room', level: 1, bays: ['A1-B2'] }],
  pads: [
    { id: 'P-1', level: 1, x: 4, z: 4, sizeX: 5.1, sizeZ: 2.1, height: 0.15 },
    { id: 'P-2', level: 1, x: 12, z: 4, sizeX: 2.1, sizeZ: 5.1, height: 0.15 },
  ],
  units: [
    { tag: 'CH-01', what: 'Chiller', model: 'M-100', length: 4.5, width: 1.5, height: 2, pad: 'P-1', orderLine: 'OL-12' },
    { tag: 'G-01', model: 'M-200', length: 2.4, width: 1.2, height: 1.8, pad: 'P-2' },
  ],
});

const fails = (e: Equipment, sentence: string) => {
  let caught: unknown;
  try {
    validateEquipment(SPEC, e);
  } catch (err) {
    caught = err;
  }
  expect(caught).toBeInstanceOf(EquipmentError);
  expect(caught).toBeInstanceOf(SpecError);
  expect((caught as Error).message).toBe(sentence);
};

describe('kinds', () => {
  it('has twelve kinds, the ten structural ones first', () => {
    expect([...ELEMENT_KINDS]).toEqual([...STRUCTURE_KINDS, 'pad', 'unit']);
    expect(ELEMENT_KINDS).toHaveLength(12);
    expect([...EQUIPMENT_KINDS]).toEqual(['pad', 'unit']);
    expect(isEquipmentKind('pad')).toBe(true);
    expect(isEquipmentKind('unit')).toBe(true);
    expect(isEquipmentKind('column')).toBe(false);
  });

  it('every kind has a colour and sits in exactly one layer', () => {
    for (const kind of ELEMENT_KINDS) {
      expect(KIND_COLOUR[kind]).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(LAYERS.filter((l) => (l.kinds as readonly string[]).includes(kind))).toHaveLength(1);
    }
    expect(layerOf('pad')).toBe('equipment');
    expect(layerOf('unit')).toBe('equipment');
  });

  it('no scope of the structure check lists a pad or a unit', () => {
    for (const scope of SCOPES) {
      expect(scope.kinds as readonly string[]).not.toContain('pad');
      expect(scope.kinds as readonly string[]).not.toContain('unit');
    }
  });
});

describe('bays and floors', () => {
  it('names the bay under a point', () => {
    expect(bayOf(DEMO_SPEC, 1, 1)).toBe('A1-B2');
    expect(bayOf(DEMO_SPEC, 5, 6)).toBe('B2-C3');
    expect(bayOf(DEMO_SPEC, 3.6, 0)).toBe('A1-B2');
    expect(bayOf(DEMO_SPEC, -0.1, 1)).toBeUndefined();
    expect(bayOf(DEMO_SPEC, 1, 20)).toBeUndefined();
  });

  it('gives the floor of a level and refuses a level that is not there', () => {
    expect(floorLevel(DEMO_SPEC, 0)).toBe(0.45);
    expect(floorLevel(DEMO_SPEC, 3)).toBe(frameLevels(DEMO_SPEC)[3]);
    expect(() => floorLevel(DEMO_SPEC, 5)).toThrow('There is no Level 5 in this building.');
    expect(() => floorLevel(DEMO_SPEC, 1.5)).toThrow(SpecError);
  });

  it('measures how far a point is inside a rectangle', () => {
    const r = { x0: 0, x1: 4, z0: 0, z1: 2 };
    expect(signedInside(r, 2, 1)).toBe(1);
    expect(signedInside(r, 1, 1)).toBe(1);
    expect(signedInside(r, 6, 1)).toBe(-2);
    expect(signedInside(r, 7, 6)).toBe(-5);
  });
});

describe('equipment boxes', () => {
  it('turns pads and units into boxes on the right floor', () => {
    const e = list();
    validateEquipment(SPEC, e);
    const els = equipmentElements(SPEC, e);
    expect(els.map((x) => x.id)).toEqual(['PAD-P-1', 'PAD-P-2', 'UNIT-CH-01', 'UNIT-G-01']);
    expect(new Set(els.map((x) => x.id)).size).toBe(els.length);
    const floor = floorLevel(SPEC, 1);
    const [p1, , u1, u2] = els as [(typeof els)[number], unknown, (typeof els)[number], (typeof els)[number]];
    expect(p1.kind).toBe('pad');
    expect(p1.center[1] - p1.size[1] / 2).toBeCloseTo(floor, 3);
    expect(u1.kind).toBe('unit');
    expect(u1.center[1] - u1.size[1] / 2).toBeCloseTo(floor + 0.15, 3);
    expect(u1.size).toEqual([4.5, 2, 1.5]);
    expect(u2.size).toEqual([1.2, 1.8, 2.4]);
    expect(unitFootprint(e.pads[1]!, e.units[1]!).z1 - unitFootprint(e.pads[1]!, e.units[1]!).z0).toBeCloseTo(2.4, 6);
    expect(p1.props.Room).toBe('Plant room');
    expect(p1.props['Planned unit']).toBe('CH-01');
    expect(p1.props.Size).toBe('5100 × 2100 mm');
    expect(u1.label).toBe('CH-01, Chiller, pad P-1, Level 1');
    expect(u2.label).toBe('G-01, pad P-2, Level 1');
    expect(u1.props.Size).toBe('4.5 × 1.5 × 2.0 m');
    expect(u1.props['Order line']).toBe('OL-12');
    expect(u2.props['Order line']).toBeUndefined();
  });

  it('draws a pad and a unit as one box each', () => {
    const e = list();
    validateEquipment(SPEC, e);
    for (const el of equipmentElements(SPEC, e)) {
      const parts = partsOf(el);
      expect(parts).toHaveLength(1);
      expect(parts[0]!.shape).toBe('box');
    }
  });

  it('makes no element for a unit with no pad', () => {
    const e = list();
    delete e.units[1]!.pad;
    expect(equipmentElements(SPEC, e).map((x) => x.id)).toEqual(['PAD-P-1', 'PAD-P-2', 'UNIT-CH-01']);
  });
});

describe('validateEquipment', () => {
  it('refuses a list that cannot be built, in plain words', () => {
    const dup = list();
    dup.pads[1]!.id = 'P-1';
    fails(dup, 'Pad P-1 is in the list twice.');

    const tag = list();
    tag.units[1]!.tag = 'CH-01';
    fails(tag, 'Unit CH-01 is in the list twice.');

    const high = list();
    high.pads[0]!.level = 5;
    fails(high, 'Pad P-1 is on Level 5, but the frame is cast to Level 2.');

    const out = list();
    out.pads[1]!.x = 16;
    fails(out, 'Pad P-2 reaches outside the building grid.');

    const col = list();
    col.pads[0]!.x = 8;
    col.pads[0]!.z = 8;
    fails(col, 'Pad P-1 stands on column B2.');

    const over = list();
    over.pads[1]!.x = 5;
    over.pads[1]!.z = 4;
    fails(over, 'Pads P-1 and P-2 overlap.');

    const gone = list();
    gone.units[1]!.pad = 'P-9';
    fails(gone, 'Unit G-01 is planned for pad P-9, which is not in the list.');

    const two = list();
    two.units[1]!.pad = 'P-1';
    fails(two, 'Pad P-1 has two planned units: CH-01 and G-01.');

    const big = list();
    big.units[1]!.length = 5.4;
    fails(big, 'Unit G-01 is larger than pad P-2.');

    const tall = list();
    tall.units[1]!.height = 2.5;
    fails(tall, 'Unit G-01 is taller than Level 1 allows.');

    const nobay = list();
    nobay.rooms[0]!.bays = ['A1-B9'];
    fails(nobay, 'Room Plant room names bay A1-B9, which is not on the grid.');

    const twice = list();
    twice.rooms.push({ name: 'Store', level: 1, bays: ['A1-B2'] });
    fails(twice, 'Bay A1-B2 of Level 1 is in two rooms: Plant room and Store.');
  });
});

describe('EquipmentSchema', () => {
  it('reads the same list back through its schema', () => {
    const e = list();
    expect(EquipmentSchema.parse(e)).toEqual(e);
    const bad = list();
    bad.units[0]!.tag = 'ch 01';
    expect(EquipmentSchema.safeParse(bad).success).toBe(false);
  });
});
