import { describe, expect, it } from 'vitest';
import { SAMPLE_JOB } from '../../../../shared/place/sample';
import { linkReport, orderLineId, type BuyerRecords } from '../../../../shared/records';
import { REC, orderSchedule } from './recordData';
import type { ProjectRecordsResponse } from './unitApi';

function responseOf(records: BuyerRecords): ProjectRecordsResponse {
  return { projectId: SAMPLE_JOB.id, sample: true, source: 'examples/plant-building/job.json', records, report: linkReport(records, SAMPLE_JOB.equipment) };
}

const response = responseOf(SAMPLE_JOB.records);
const lines = SAMPLE_JOB.records.purchase_orders.flatMap((po) => po.lines.map((row) => ({ po, row })));

describe('orderSchedule', () => {
  it('one row an order line, in the order of the records', () => {
    const rows = orderSchedule(response);
    expect(rows).toHaveLength(6);
    expect(rows.map((r) => r.id)).toEqual(lines.map(({ po, row }) => orderLineId(po.number, row.line)));
    expect(rows.map((r) => r.id)).toEqual(['PO 1045 line 2', 'PO 1045 line 3', 'PO 1052 line 1', 'PO 1061 line 1', 'PO 1061 line 2', 'PO 1088 line 1']);
  });

  it('what is linked', () => {
    const d013 = SAMPLE_JOB.records.deliveries.find((d) => d.id === 'D-013');
    expect(d013).toBeDefined();
    const row = orderSchedule(response).find((r) => r.id === 'PO 1045 line 2');
    expect(row).toMatchObject({
      order: 'PO 1045',
      line: 2,
      unit: 'CH-01',
      delivery: { id: 'D-013', day: d013?.date },
      submittal: { revision: 'B', status: 'approved', approved: true },
      activity: true,
    });
    expect(row?.delivery?.day).toBe('2026-12-12');
  });

  it('what is missing is absent, never filled in', () => {
    const { records } = SAMPLE_JOB;
    for (const row of orderSchedule(response)) {
      const unit = row.unit as string;
      expect(row.submittal !== undefined).toBe(records.submittals.some((s) => s.equipment_tag === unit));
      expect(row.activity).toBe(records.p6_activities.some((a) => a.equipment_tags.includes(unit)));
    }
    const noDeliveries = orderSchedule(responseOf({ ...records, deliveries: [] }));
    expect(noDeliveries).toHaveLength(6);
    for (const row of noDeliveries) expect('delivery' in row).toBe(false);

    const noTag = responseOf({
      ...records,
      purchase_orders: records.purchase_orders.map((po) => ({
        ...po,
        lines: po.lines.map((l) => {
          const { equipment_tag: _tag, ...rest } = l;
          return po.number === 'PO 1045' && l.line === 2 ? rest : l;
        }),
      })),
    });
    const row = orderSchedule(noTag).find((r) => r.id === 'PO 1045 line 2');
    expect(row).toBeDefined();
    expect('unit' in (row ?? {})).toBe(false);
    expect('submittal' in (row ?? {})).toBe(false);
    expect(row?.activity).toBe(false);
  });

  it("a submittal that is not approved says the buyer's word", () => {
    const records: BuyerRecords = {
      ...SAMPLE_JOB.records,
      submittals: SAMPLE_JOB.records.submittals.map((s) => (s.equipment_tag === 'CH-01' ? { ...s, approval_status: 'submitted' } : s)),
    };
    const row = orderSchedule(responseOf(records)).find((r) => r.unit === 'CH-01');
    expect(row?.submittal).toEqual({ revision: 'B', status: 'submitted', approved: false });
  });

  it('the heads have both languages', () => {
    expect(REC.order).toEqual({ en: 'Order', hi: 'ऑर्डर' });
    expect(REC.unit).toEqual({ en: 'Unit', hi: 'यूनिट' });
    expect(REC.delivery).toEqual({ en: 'Delivery', hi: 'डिलीवरी' });
    expect(REC.submittalHead).toEqual({ en: 'Submittal', hi: 'सबमिटल' });
    expect(REC.p6).toEqual({ en: 'P6', hi: 'P6' });
  });
});
