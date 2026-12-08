import { describe, expect, it } from 'vitest';
import { jobProject } from '../../../../shared/place/job';
import { SAMPLE_JOB } from '../../../../shared/place/sample';
import { linkReport, type BuyerRecords } from '../../../../shared/records';
import type { Project } from '../../../../shared/types';
import { say } from '../../../../shared/words';
import { REC, headline, recordTables, reportLists } from './recordData';
import type { ProjectRecordsResponse } from './unitApi';

const project: Project = jobProject(SAMPLE_JOB);

function responseOf(records: BuyerRecords): ProjectRecordsResponse {
  return { projectId: SAMPLE_JOB.id, sample: true, source: 'examples/plant-building/job.json', records, report: linkReport(records, SAMPLE_JOB.equipment) };
}

const table = (response: ProjectRecordsResponse, key: string, lang: 'en' | 'hi' = 'en') => {
  const found = recordTables(response, project, lang).find((t) => t.key === key);
  if (!found) throw new Error(`no ${key} table`);
  return found;
};

describe('the buyer\'s records page', () => {
  it('the headline is the report', () => {
    const { answer, rest } = headline(responseOf(SAMPLE_JOB.records).report);
    expect(answer.en).toBe('6 order lines, 6 linked to a delivery, 0 with no delivery');
    expect(rest.en).toBe('0 units with no planned pad');
    expect(answer.hi).toBe('6 ऑर्डर लाइन, 6 डिलीवरी से जुड़ी, 0 बिना डिलीवरी');
    expect(say(REC.pads, 'en', { n: 0 })).toBe(rest.en);
  });

  it('unlinked rows come first', () => {
    const records: BuyerRecords = { ...SAMPLE_JOB.records, deliveries: SAMPLE_JOB.records.deliveries.filter((d) => d.id !== 'D-017') };
    const response = responseOf(records);
    const { answer } = headline(response.report);
    expect(answer.en).toBe('6 order lines, 5 linked to a delivery, 1 with no delivery');
    const orders = table(response, 'orders');
    expect(orders.rows[0]?.cells[0]).toBe('PO 1052 line 1');
    expect(orders.rows[0]?.unlinked).toBe(true);
    expect(orders.rows[0]?.cells.at(-1)).toEqual({ none: REC.noDelivery });
    expect(orders.rows.slice(1).every((r) => !r.unlinked)).toBe(true);
    expect(orders.rows[1]?.cells[0]).toBe('PO 1045 line 2');
    expect(orders.count).toBe(6);
  });

  it('puts a unit with no planned pad first in the units table', () => {
    const equipment = { ...SAMPLE_JOB.equipment, units: SAMPLE_JOB.equipment.units.map((u) => (u.tag === 'G-01' ? { ...u, pad: undefined } : u)) };
    const records = SAMPLE_JOB.records;
    const response: ProjectRecordsResponse = { ...responseOf(records), report: linkReport(records, equipment) };
    const units = recordTables(response, { ...project, equipment }, 'en').find((t) => t.key === 'units');
    expect(units?.rows[0]?.cells).toEqual(['G-01', 'generator', { none: REC.noPad }]);
    expect(units?.rows[0]?.unlinked).toBe(true);
    expect(headline(response.report).rest.en).toBe('1 units with no planned pad');
  });

  it('the lists that are not empty', () => {
    const lists = reportLists(responseOf(SAMPLE_JOB.records).report);
    expect(lists.map((l) => l.key)).toEqual(['unitsWithoutSubmittal', 'unitsWithoutActivity']);
    expect(lists[0]?.heading).toEqual(REC.noSubmittal);
    expect(lists[0]?.heading?.en).toBe('No submittal');
    expect(lists[0]?.ids).toEqual(['AH-02', 'TX-01']);
    expect(lists[1]?.heading?.en).toBe('No schedule activity');
    expect(lists[1]?.ids).toEqual(['AH-02', 'TX-01']);
  });

  it('shows a list that has no words under the report\'s own key', () => {
    const report = { ...responseOf(SAMPLE_JOB.records).report, submittalsNotApproved: ['CH-09'], noDelivery: ['PO 1045 line 3'] };
    const lists = reportLists(report, 'hi');
    expect(lists[0]).toMatchObject({ key: 'noDelivery', ids: ['PO 1045 लाइन 3'] });
    const own = lists.find((l) => l.key === 'submittalsNotApproved');
    expect(own?.heading).toBeUndefined();
    expect(own?.ids).toEqual(['CH-09']);
  });

  it('the activities table has no id column when no activity has an id', () => {
    const acts = table(responseOf(SAMPLE_JOB.records), 'activities');
    expect(acts.heads).toEqual([REC.name, REC.starts]);
    expect(acts.rows[0]?.cells).toEqual(['Set chillers, Level 3', '12 Dec']);
    const withIds: BuyerRecords = { ...SAMPLE_JOB.records, p6_activities: SAMPLE_JOB.records.p6_activities.map((a, i) => ({ ...a, id: `A${i + 1}` })) };
    const withId = table(responseOf(withIds), 'activities');
    expect(withId.heads).toEqual([REC.yourId, REC.name, REC.starts]);
    expect(withId.rows[0]?.cells).toEqual(['A1', 'Set chillers, Level 3', '12 Dec']);
  });

  it('both languages', () => {
    const orders = table(responseOf(SAMPLE_JOB.records), 'orders', 'hi');
    const ch02 = orders.rows.find((r) => r.cells[0] === 'PO 1045 लाइन 3');
    expect(ch02).toBeDefined();
    expect(ch02?.cells[2]).toBe('Set chillers, Level 4, 14 दिसंबर');
    const deliveries = table(responseOf(SAMPLE_JOB.records), 'deliveries', 'hi');
    expect(deliveries.rows.find((r) => r.id === 'D-014')?.cells).toEqual(['D-014', 'PO 1045 लाइन 3', '14 दिसंबर']);
    const units = table(responseOf(SAMPLE_JOB.records), 'units', 'hi');
    expect(units.rows.find((r) => r.id === 'CH-01')?.cells).toEqual(['CH-01', 'चिलर', 'पैड P-1, लेवल 3']);
    expect(table(responseOf(SAMPLE_JOB.records), 'units').rows.find((r) => r.id === 'CH-01')?.cells[2]).toBe('Pad P-1, Level 3');
  });

  it('leaves a record that is not there empty, and an unlinked order line has its words', () => {
    const orders = table(responseOf(SAMPLE_JOB.records), 'orders');
    const tx = orders.rows.find((r) => r.id === 'PO 1088 line 1');
    expect(tx?.cells).toEqual(['PO 1088 line 1', '', '', 'D-025']);
  });
});
