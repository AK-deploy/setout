import { describe, expect, it } from 'vitest';
import type { Place } from '../place/place.js';
import { SAMPLE_JOB } from '../place/sample.js';
import type { BuyerRecords } from '../records.js';
import { orderLineId, plannedAtPad } from '../records.js';
import { type Decided, decideUnit, firstDifference, orderLines, sameText } from './compare.js';
import { readPlate } from './plate.js';
import {
  type PlateReply,
  REPLY_CH01,
  REPLY_CH02,
  REPLY_DEVICE,
  REPLY_G01,
  REPLY_HIDDEN,
  REPLY_SIZE,
} from './replies.js';
import type { PlatePart } from './types.js';

const { records, equipment, spec } = SAMPLE_JOB;

const plateOf = (reply: PlateReply): PlatePart => readPlate(reply, REPLY_SIZE);
const placedAt = (padId: string, level: number): Place => ({ status: 'placed', basis: 'placed_by_geometry', sheet: 'floor-3', level, aimAt: 'unit', pad: { id: padId, level } });
const placedNoPad: Place = { status: 'placed', basis: 'placed_by_geometry', sheet: 'floor-3', level: 3, aimAt: 'unit' };
const cannotPlace: Place = { status: 'cannot_place', reason: 'no_sheet_in_view' };

const run = (reply: PlateReply | PlatePart, place: Place, over: { records?: BuyerRecords; padId?: string } = {}): Decided => {
  const rec = over.records ?? records;
  const plate = 'plate_found' in reply ? plateOf(reply) : reply;
  const planned = over.padId !== undefined ? plannedAtPad(equipment, rec, over.padId) : undefined;
  return decideUnit({ place, plate, planned, records: rec, equipment, spec });
};

const withSerial = (rec: BuyerRecords, tag: string, serial: string | undefined): BuyerRecords => ({
  ...rec,
  purchase_orders: rec.purchase_orders.map((po) => ({
    ...po,
    lines: po.lines.map((l) => {
      if (l.equipment_tag !== tag) return l;
      const { serial: _drop, ...rest } = l;
      return serial === undefined ? rest : { ...rest, serial };
    }),
  })),
});

const plateOnly = (model: string, serial?: string): PlatePart => ({
  status: 'read',
  model: { text: model },
  ...(serial !== undefined ? { serial: { text: serial } } : {}),
});

describe('sameText and firstDifference', () => {
  it('the comparison is exact', () => {
    expect(firstDifference('K24-07731', 'k24-07731')).toBe(1);
    expect(firstDifference('K24 07731', 'K24-07731')).toBe(4);
    expect(sameText(' K24-07731 ', 'K24-07731')).toBe(true);
    expect(firstDifference(' K24-07731 ', 'K24-07731')).toBeUndefined();
    expect(firstDifference('K24-0773', 'K24-07731')).toBe(9);
    expect(firstDifference('K24-O7731', 'K24-07731')).toBe(5);
  });
});

describe('orderLines', () => {
  it('lists every line in record order with its id', () => {
    expect(orderLines(records).map((l) => l.id)).toEqual(['PO 1045 line 2', 'PO 1045 line 3', 'PO 1052 line 1', 'PO 1061 line 1', 'PO 1061 line 2', 'PO 1088 line 1']);
  });
});

describe('decideUnit', () => {
  it('headline', () => {
    const d = run(REPLY_CH02, placedAt('P-1', 3), { padId: 'P-1' });
    expect(d.outcome).toBe('right_model_planned_elsewhere');
    expect(d.unit).toMatchObject({ tag: 'CH-02', plannedPad: 'P-2', plannedLevel: 4, plannedRoom: 'Level 4 plant room' });
    expect(d.unitRecords?.orderLine?.id).toBe('PO 1045 line 3');
    expect(d.unitRecords?.delivery?.id).toBe('D-014');
    const rows = d.compared.map((c) => [c.id, c.field, c.match, c.differsAt]);
    expect(rows).toContainEqual(['PO 1045 line 3', 'model', true, undefined]);
    expect(rows).toContainEqual(['PO 1045 line 3', 'serial', true, undefined]);
    expect(rows).toContainEqual(['PO 1045 line 2', 'serial', false, 8]);
    expect(rows).toHaveLength(3);
  });

  it('plain success', () => {
    const d = run(REPLY_CH01, placedAt('P-1', 3), { padId: 'P-1' });
    expect(d.outcome).toBe('right_unit_right_place');
    expect(d.unitRecords?.delivery?.id).toBe('D-013');
    expect(d.submittalApproved).toBe(true);
    expect(d.compared).toHaveLength(2);
    expect(d.compared.every((c) => c.match)).toBe(true);
  });

  it('drop-off case', () => {
    const d = run(REPLY_G01, placedAt('P-1', 3), { padId: 'P-1' });
    expect(d.outcome).toBe('right_model_planned_elsewhere');
    expect(d.unit).toMatchObject({ tag: 'G-01', plannedPad: 'P-3', plannedLevel: 3 });
  });

  it("a judge's own device", () => {
    const d = run(REPLY_DEVICE, placedAt('P-1', 3), { padId: 'P-1' });
    expect(d.outcome).toBe('on_no_order');
    expect(d.unit).toBeUndefined();
    expect(d.nearest).toHaveLength(2);
    for (const n of d.nearest) {
      expect(n.id.startsWith('PO 1045 line')).toBe(true);
      expect(n.field).toBe('model');
      expect(n.differsAt).toBe(8);
    }
    expect(d.compared).toHaveLength(2);
    expect(d.compared.every((c) => !c.match)).toBe(true);
  });

  it('one character changed', () => {
    const rec = withSerial(records, 'CH-02', 'K24-O7731');
    const d = run(REPLY_CH02, placedAt('P-1', 3), { records: rec });
    expect(d.outcome).toBe('on_no_order');
    expect(d.unit).toBeUndefined();
    expect(d.nearest[0]).toMatchObject({ id: 'PO 1045 line 3', field: 'serial', differsAt: 5 });
  });

  it('cannot place, plate still answered', () => {
    const d = run(REPLY_CH02, cannotPlace);
    expect(d.outcome).toBe('cannot_place');
    expect(d.unit).toMatchObject({ tag: 'CH-02', plannedPad: 'P-2', plannedLevel: 4 });
    expect(d.compared.filter((c) => c.match)).toHaveLength(2);
  });

  it('on no order needs no place', () => {
    expect(run(REPLY_DEVICE, cannotPlace).outcome).toBe('on_no_order');
  });

  it('cannot read comes first', () => {
    for (const place of [placedAt('P-1', 3), placedAt('P-2', 4), cannotPlace, placedNoPad]) {
      const d = run(REPLY_HIDDEN, place);
      expect(d.outcome).toBe('cannot_read_plate');
      expect(d.unit).toBeUndefined();
      expect(d.compared).toEqual([]);
    }
  });

  it('on no planned pad', () => {
    expect(run(REPLY_CH01, placedNoPad).outcome).toBe('right_model_planned_elsewhere');
  });

  it('records with no serial name no unit', () => {
    const rec = withSerial(withSerial(records, 'CH-01', undefined), 'CH-02', undefined);
    const d = run(REPLY_CH02, placedAt('P-1', 3), { records: rec });
    expect(d.outcome).toBe('model_only');
    expect(d.why).toBe('no_serial_on_record');
    expect(d.candidates.map((c) => c.tag)).toEqual(['CH-01', 'CH-02']);
    expect(d.unit).toBeUndefined();
  });

  it('a plate with no serial', () => {
    const d = run(plateOnly('WC-350-A'), placedAt('P-1', 3));
    expect(d.outcome).toBe('model_only');
    expect(d.why).toBe('no_serial_on_plate');
    expect(d.candidates.map((c) => c.tag)).toEqual(['CH-01', 'CH-02']);
    expect(d.unit).toBeUndefined();
    expect(run(plateOnly('XX-1'), placedAt('P-1', 3)).outcome).toBe('on_no_order');
  });

  it('an order line with no pad', () => {
    const rec: BuyerRecords = {
      ...records,
      purchase_orders: [...records.purchase_orders, { number: 'PO 2000', lines: [{ line: 1, equipment_tag: 'ZZ-9', model: 'ZZ-100-A', serial: 'Z24-00001' }] }],
    };
    const d = run(plateOnly('ZZ-100-A', 'Z24-00001'), placedAt('P-1', 3), { records: rec });
    expect(d.outcome).toBe('no_planned_pad');
    expect(d.unit).toEqual({ tag: 'ZZ-9' });
    // A line with no tag at all names no unit.
    const bare: BuyerRecords = { ...records, purchase_orders: [{ number: 'PO 2000', lines: [{ line: 1, model: 'ZZ-100-A', serial: 'Z24-00001' }] }] };
    const e = run(plateOnly('ZZ-100-A', 'Z24-00001'), placedAt('P-1', 3), { records: bare });
    expect(e.outcome).toBe('no_planned_pad');
    expect(e.unit).toBeUndefined();
  });

  it('not assessed and not asked decide nothing', () => {
    for (const status of ['not_assessed', 'not_asked', 'reading'] as const) {
      const d = run({ status }, placedAt('P-1', 3));
      expect(d.outcome).toBeNull();
      expect(d.compared).toEqual([]);
      expect(d.candidates).toEqual([]);
      expect(d.nearest).toEqual([]);
    }
  });

  it('an unapproved submittal is a flag, not an outcome', () => {
    const rec: BuyerRecords = { ...records, submittals: records.submittals.map((s) => (s.equipment_tag === 'CH-01' ? { ...s, approval_status: 'revise and resubmit' } : s)) };
    const d = run(REPLY_CH01, placedAt('P-1', 3), { records: rec });
    expect(d.outcome).toBe('right_unit_right_place');
    expect(d.submittalApproved).toBe(false);
  });

  it('only identifiers from the plate or a record', () => {
    const rec = withSerial(records, 'CH-02', 'K24-O7731');
    const cases: { reply: PlateReply; d: Decided }[] = [
      { reply: REPLY_CH02, d: run(REPLY_CH02, placedAt('P-1', 3), { padId: 'P-1' }) },
      { reply: REPLY_CH01, d: run(REPLY_CH01, placedAt('P-1', 3), { padId: 'P-1' }) },
      { reply: REPLY_G01, d: run(REPLY_G01, placedAt('P-1', 3), { padId: 'P-1' }) },
      { reply: REPLY_DEVICE, d: run(REPLY_DEVICE, placedAt('P-1', 3), { padId: 'P-1' }) },
      { reply: REPLY_CH02, d: run(REPLY_CH02, placedAt('P-1', 3), { records: rec }) },
      { reply: REPLY_CH02, d: run(REPLY_CH02, cannotPlace) },
      { reply: REPLY_HIDDEN, d: run(REPLY_HIDDEN, cannotPlace) },
    ];
    const known = new Set<string>();
    const collect = (v: unknown) => {
      if (typeof v === 'string') known.add(v);
      else if (Array.isArray(v)) v.forEach(collect);
      else if (typeof v === 'object' && v !== null) Object.values(v).forEach(collect);
    };
    for (const r of [records, rec]) {
      collect(r);
      for (const l of orderLines(r)) known.add(l.id);
    }
    collect(equipment);
    for (const { reply, d } of cases) {
      const plateLines = reply.lines.map((l) => l.text);
      const identifiers: string[] = [];
      const walk = (v: unknown, key = '') => {
        if (typeof v === 'string') {
          if (['id', 'unit', 'tag', 'what', 'whatHi', 'plannedPad', 'plannedRoom', 'plannedRoomHi', 'recordText', 'plateText'].includes(key)) identifiers.push(v);
        } else if (Array.isArray(v)) v.forEach((x) => walk(x, key));
        else if (typeof v === 'object' && v !== null) for (const [k, x] of Object.entries(v)) walk(x, k);
      };
      walk({ unit: d.unit, compared: d.compared, nearest: d.nearest, candidates: d.candidates });
      for (const s of identifiers) {
        expect(known.has(s) || plateLines.some((line) => line.includes(s))).toBe(true);
      }
    }
    expect(orderLineId('PO 1045', 3)).toBe('PO 1045 line 3');
  });
});
