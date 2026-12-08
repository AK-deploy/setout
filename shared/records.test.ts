import { describe, expect, it } from 'vitest';
import type { Equipment } from './equipment.js';
import type { BuyerRecords } from './records.js';
import {
  RECORD_LABELS,
  dayMonth,
  isApproved,
  linkReport,
  orderLineId,
  orderLineIdHi,
  plannedAtPad,
  recordWords,
  recordsOfUnit,
  validateRecords,
} from './records.js';

const good = (): BuyerRecords => ({
  sample: true,
  purchase_orders: [
    {
      number: 'PO 1045',
      lines: [
        { line: 2, item: 'Chiller', equipment_tag: 'CH-01', model: 'WC-350-A', serial: 'K24-07729' },
        { line: 3, item: 'Chiller', equipment_tag: 'CH-02', model: 'WC-350-A', serial: 'K24-07731' },
      ],
    },
  ],
  submittals: [{ number: 'S-210', equipment_tag: 'CH-01', approval_status: 'approved', revision: 'B', required_on_job: '2026-12-12' }],
  deliveries: [
    { id: 'D-013', purchase_order: 'PO 1045', line: 2, date: '2026-12-12', dropoff_location: { pad: 'P-1', level: 3 } },
    { id: 'D-014', purchase_order: 'PO 1045', line: 3, date: '2026-12-14', dropoff_location: { pad: 'P-2', level: 4 } },
  ],
  p6_activities: [{ id: 'A-10', name: 'Set chillers, Level 3', date: '2026-12-12', equipment_tags: ['CH-01'] }],
});

const problems = (input: unknown) => {
  const r = validateRecords(input);
  if (r.ok) throw new Error('expected problems');
  return r.problems;
};

describe('validateRecords', () => {
  it('accepts the shape and names every problem in a bad file', () => {
    const ok = validateRecords(good());
    expect(ok.ok).toBe(true);

    const misspelt = { ...good(), p6_activites: [] };
    expect(problems(misspelt)).toEqual([{ path: 'p6_activites', code: 'shape', message: 'Unrecognized key: "p6_activites"' }]);

    const zero = good();
    (zero.purchase_orders[0] as { lines: { line: number }[] }).lines[0]!.line = 0;
    const zeroProblems = problems(zero);
    expect(zeroProblems).toHaveLength(1);
    expect(zeroProblems[0]).toMatchObject({ path: 'purchase_orders.0.lines.0.line', code: 'shape' });

    const bad = good();
    bad.deliveries.push({ id: 'D-013', purchase_order: 'PO 1045', line: 2, date: '2026-02-30' });
    bad.purchase_orders[0]!.lines[1]!.equipment_tag = 'CH-01';
    const found = problems(bad);
    expect(found).toEqual([
      {
        path: 'purchase_orders.0.lines.1.equipment_tag',
        code: 'duplicate_id',
        message: 'Two order lines name CH-01: PO 1045 line 2 and PO 1045 line 3.',
      },
      { path: 'deliveries.2.id', code: 'duplicate_id', message: 'Delivery D-013 is in the records twice.' },
      { path: 'deliveries.2.date', code: 'bad_date', message: '2026-02-30 is not a day on the calendar.' },
    ]);
  });

  it('reports a date not written as a day, and a missing list, as shape problems', () => {
    const bad = good();
    bad.deliveries[0]!.date = '12 Dec';
    expect(problems(bad)[0]).toMatchObject({ path: 'deliveries.0.date', code: 'shape' });
    const { p6_activities: _gone, ...rest } = good();
    expect(problems(rest)[0]).toMatchObject({ path: 'p6_activities', code: 'shape' });
    expect(validateRecords(undefined).ok).toBe(false);
    expect(validateRecords('records').ok).toBe(false);
  });

  it('names a repeated purchase order, line, activity id and submittal tag', () => {
    const r = good();
    r.purchase_orders.push({ number: 'PO 1045', lines: [{ line: 1 }, { line: 1 }] });
    r.p6_activities.push({ id: 'A-10', name: 'Again', date: '2026-12-13', equipment_tags: [] });
    r.submittals.push({ equipment_tag: 'CH-01', approval_status: 'in review' });
    const codes = problems(r).map((p) => `${p.path} ${p.code}`);
    expect(codes).toEqual([
      'purchase_orders.1.number duplicate_id',
      'purchase_orders.1.lines.1.line duplicate_id',
      'p6_activities.1.id duplicate_id',
      'submittals.1.equipment_tag duplicate_id',
    ]);
    expect(problems(r)[3]?.message).toBe('Two submittals name CH-01: submittal S-210 and submittal 2 of the list.');
  });

  it('never treats O and 0 as the same', () => {
    const r = good();
    r.purchase_orders[0]!.lines[1]!.serial = 'K24-O7731';
    r.purchase_orders[0]!.lines[0]!.serial = 'K24-07731';
    r.purchase_orders[0]!.lines[1]!.equipment_tag = 'CH-02';
    const copy = JSON.parse(JSON.stringify(r)) as BuyerRecords;
    const out = validateRecords(r);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.records).toEqual(copy);
    const serials = out.records.purchase_orders[0]!.lines.map((l) => l.serial);
    expect(serials).toEqual(['K24-07731', 'K24-O7731']);
    expect(serials[0]).not.toBe(serials[1]);
  });

  it('keeps every character of a model and a serial, inner spaces and case included', () => {
    const r = good();
    r.purchase_orders[0]!.lines[0]!.model = ' wc-350-a ';
    r.purchase_orders[0]!.lines[0]!.serial = 'k24  07729';
    const out = validateRecords(r);
    expect(out.ok).toBe(true);
    if (out.ok) expect(out.records.purchase_orders[0]!.lines[0]).toMatchObject({ model: ' wc-350-a ', serial: 'k24  07729' });
  });

  it('gives one duplicate_id problem naming both lines when two lines share model and serial', () => {
    const r = good();
    r.purchase_orders[0]!.lines[1]!.serial = 'K24-07729';
    const found = problems(r);
    expect(found).toHaveLength(1);
    expect(found[0]).toEqual({
      path: 'purchase_orders.0.lines.1.serial',
      code: 'duplicate_id',
      message: 'Two order lines carry model WC-350-A and serial K24-07729: PO 1045 line 2 and PO 1045 line 3.',
    });
  });

  it('gives no problem for the same serial under a different model', () => {
    const r = good();
    r.purchase_orders[0]!.lines[1]!.serial = 'K24-07729';
    r.purchase_orders[0]!.lines[1]!.model = 'WC-350-B';
    expect(validateRecords(r).ok).toBe(true);
  });

  it('accepts a day in a leap year and refuses one in a year that is not', () => {
    const r = good();
    r.deliveries[0]!.date = '2028-02-29';
    expect(validateRecords(r).ok).toBe(true);
    r.deliveries[0]!.date = '2026-02-29';
    expect(problems(r)[0]).toMatchObject({ path: 'deliveries.0.date', code: 'bad_date' });
    r.deliveries[0]!.date = '2026-13-01';
    expect(problems(r)[0]).toMatchObject({ path: 'deliveries.0.date', code: 'bad_date' });
  });

  it('refuses an overlong string and a list over its limit', () => {
    const r = good();
    r.purchase_orders[0]!.lines[0]!.item = 'x'.repeat(121);
    expect(problems(r)[0]).toMatchObject({ path: 'purchase_orders.0.lines.0.item', code: 'shape' });
    const r2 = good();
    r2.purchase_orders[0]!.number = 'P'.repeat(41);
    expect(problems(r2)[0]).toMatchObject({ path: 'purchase_orders.0.number', code: 'shape' });
  });
});

describe('isApproved', () => {
  it('reads the buyer’s word without case or outer spaces', () => {
    expect(isApproved({ approval_status: ' Approved ' })).toBe(true);
    expect(isApproved({ approval_status: 'in review' })).toBe(false);
  });
});

const equipment: Equipment = {
  rooms: [],
  pads: [
    { id: 'P-1', level: 3, x: 3, z: 3, sizeX: 5, sizeZ: 2, height: 0.15 },
    { id: 'P-2', level: 4, x: 3, z: 3, sizeX: 5, sizeZ: 2, height: 0.15 },
    { id: 'P-3', level: 3, x: 9, z: 3, sizeX: 4, sizeZ: 2, height: 0.15 },
  ],
  units: [
    { tag: 'CH-01', model: 'WC-350-A', length: 4.5, width: 1.5, height: 2, pad: 'P-1' },
    { tag: 'CH-02', model: 'WC-350-A', length: 4.5, width: 1.5, height: 2 },
    { tag: 'AH-01', model: 'AH-120-C', length: 3, width: 1.8, height: 1.8 },
  ],
};

/** 4 order lines, 3 deliveries, 2 submittals (one in review), 1 activity. */
const handMade = (): BuyerRecords => ({
  purchase_orders: [
    { number: 'PO 1', lines: [{ line: 1, equipment_tag: 'CH-01' }, { line: 2, equipment_tag: 'CH-02' }, { line: 3, equipment_tag: 'G-01' }] },
    { number: 'PO 2', lines: [{ line: 1 }] },
  ],
  submittals: [
    { equipment_tag: 'CH-01', approval_status: 'approved' },
    { equipment_tag: 'CH-02', approval_status: 'in review' },
  ],
  deliveries: [
    { id: 'D-1', purchase_order: 'PO 1', line: 1, date: '2026-12-12', dropoff_location: { pad: 'P-1', level: 3 } },
    { id: 'D-2', purchase_order: 'PO 1', line: 2, date: '2026-12-14', dropoff_location: 'back of the yard' },
    { id: 'D-3', purchase_order: 'PO 9', line: 1, date: '2026-12-15' },
  ],
  p6_activities: [{ name: 'Set chillers', date: '2026-12-12', equipment_tags: ['CH-01'] }],
});

describe('linkReport', () => {
  it('counts what links to what', () => {
    expect(linkReport(handMade(), equipment)).toEqual({
      orderLines: 4,
      linkedToDelivery: 2,
      noDelivery: ['PO 1 line 3', 'PO 2 line 1'],
      deliveries: 3,
      deliveriesWithoutOrderLine: ['D-3'],
      activities: 1,
      submittals: 2,
      submittalsNotApproved: ['CH-02'],
      units: 3,
      unitsWithoutPad: ['CH-02', 'AH-01'],
      unitsWithoutOrderLine: ['AH-01'],
      unitsWithoutSubmittal: ['AH-01'],
      unitsWithoutActivity: ['CH-02', 'AH-01'],
      orderLinesWithoutUnit: ['PO 1 line 3', 'PO 2 line 1'],
      deliveriesWithoutPad: ['D-2', 'D-3'],
    });
  });

  it('leaves the lists that need the project empty when there is no equipment', () => {
    const r = linkReport(handMade());
    expect(r.units).toBe(0);
    expect(r.unitsWithoutPad).toEqual([]);
    expect(r.unitsWithoutOrderLine).toEqual([]);
    expect(r.unitsWithoutSubmittal).toEqual([]);
    expect(r.unitsWithoutActivity).toEqual([]);
    expect(r.orderLinesWithoutUnit).toEqual([]);
    expect(r.orderLines).toBe(4);
    expect(r.deliveriesWithoutPad).toEqual(['D-2', 'D-3']);
  });

  it('lists a delivery whose pad the project has not', () => {
    const r = handMade();
    r.deliveries[0]!.dropoff_location = { pad: 'P-9', level: 3 };
    expect(linkReport(r, equipment).deliveriesWithoutPad).toEqual(['D-1', 'D-2', 'D-3']);
  });
});

describe('recordsOfUnit and plannedAtPad', () => {
  it('finds the records of a unit and of a pad', () => {
    const r = handMade();
    const u = recordsOfUnit(r, 'CH-01');
    expect(u.tag).toBe('CH-01');
    expect(u.orderLine).toEqual({ id: 'PO 1 line 1', purchaseOrder: 'PO 1', row: { line: 1, equipment_tag: 'CH-01' } });
    expect(u.delivery?.id).toBe('D-1');
    expect(u.submittal?.approval_status).toBe('approved');
    expect(u.activity?.name).toBe('Set chillers');

    const none = recordsOfUnit(r, 'AH-01');
    expect(none).toEqual({ tag: 'AH-01' });
    expect('submittal' in none).toBe(false);

    const at = plannedAtPad(equipment, r, 'P-1');
    expect(at?.pad.id).toBe('P-1');
    expect(at?.unit?.tag).toBe('CH-01');
    expect(at?.records?.delivery?.id).toBe('D-1');

    expect(plannedAtPad(equipment, undefined, 'P-1')).toEqual({ pad: equipment.pads[0], unit: equipment.units[0] });
    expect(plannedAtPad(equipment, r, 'P-3')).toEqual({ pad: equipment.pads[2] });
    expect(plannedAtPad(equipment, r, 'P-8')).toBeUndefined();
  });
});

describe('words', () => {
  it('writes a record in the buyer’s words, in both languages', () => {
    expect(RECORD_LABELS.required_on_job).toBe('Required on Job (ROJ)');
    expect(RECORD_LABELS.site_readiness).toBe('Site Readiness');
    expect(orderLineId('PO 1045', 3)).toBe('PO 1045 line 3');
    expect(orderLineIdHi('PO 1045', 3)).toBe('PO 1045 लाइन 3');
    expect(recordWords.orderLine({ purchaseOrder: 'PO 1052', row: { line: 1 } })).toEqual({ en: 'PO 1052 line 1', hi: 'PO 1052 लाइन 1' });
    expect(recordWords.delivery({ id: 'D-017', date: '2026-12-16' })).toEqual({ en: 'D-017, booked 16 Dec', hi: 'D-017, 16 दिसंबर को बुक' });
    expect(recordWords.submittal({ equipment_tag: 'G-01', approval_status: 'approved', revision: 'A' })).toEqual({
      en: 'approved, revision A',
      hi: 'मंज़ूर, रिविज़न A',
    });
    expect(recordWords.submittal({ equipment_tag: 'G-01', approval_status: 'approved' })).toEqual({ en: 'approved', hi: 'मंज़ूर' });
    expect(recordWords.submittal({ equipment_tag: 'G-01', approval_status: 'in review', revision: 'C' })).toEqual({
      en: 'in review, revision C',
      hi: 'in review, रिविज़न C',
    });
    const long = { equipment_tag: 'CH-02', approval_status: 'approved', revision: 'B', required_on_job: '2026-12-14' };
    expect(recordWords.submittalLong(long)).toEqual({
      en: 'Submittal approved, revision B. ROJ 14 Dec',
      hi: 'सबमिटल मंज़ूर, रिविज़न B। ROJ 14 दिसंबर',
    });
    expect(recordWords.submittalLong({ ...long, required_on_job: undefined })).toEqual({
      en: 'Submittal approved, revision B',
      hi: 'सबमिटल मंज़ूर, रिविज़न B',
    });
    expect(recordWords.dropoff({ pad: 'P-2', level: 4 })).toEqual({
      en: 'Dropoff Location: pad P-2, Level 4',
      hi: 'Dropoff Location: पैड P-2, लेवल 4',
    });
    expect(recordWords.dropoff('back of the yard')).toEqual({
      en: 'Dropoff Location: back of the yard',
      hi: 'Dropoff Location: back of the yard',
    });
    const act = { name: 'Set chillers, Level 4', date: '2026-12-14' };
    expect(recordWords.activity(act)).toEqual({ en: 'Set chillers, Level 4, 14 Dec', hi: 'Set chillers, Level 4, 14 दिसंबर' });
    expect(recordWords.activityLong(act)).toEqual({
      en: 'P6 activity: Set chillers, Level 4, 14 Dec',
      hi: 'P6 activity: Set chillers, Level 4, 14 दिसंबर',
    });
  });

  it('writes a day with Latin digits in both languages and refuses a string that is not a day', () => {
    expect(dayMonth('2026-12-14', 'en')).toBe('14 Dec');
    expect(dayMonth('2026-12-14', 'hi')).toBe('14 दिसंबर');
    expect(dayMonth('2026-12-04', 'hi')).toMatch(/^4 /);
    expect(() => dayMonth('2026-02-30', 'en')).toThrow(RangeError);
    expect(() => dayMonth('tomorrow', 'hi')).toThrow(RangeError);
  });
});
