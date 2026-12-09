import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { jobProject } from '../../../../shared/place/job';
import type { Place } from '../../../../shared/place/place';
import { SAMPLE_JOB } from '../../../../shared/place/sample';
import { linkReport, plannedAtPad, type BuyerRecords } from '../../../../shared/records';
import type { Project } from '../../../../shared/types';
import { decideUnit } from '../../../../shared/unit/compare';
import { readPlate } from '../../../../shared/unit/plate';
import { REPLY_G01, REPLY_SIZE } from '../../../../shared/unit/replies';
import type { Proposal, UnitCheck } from '../../../../shared/unit/types';
import { say } from '../../../../shared/words';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { REC, headline, recordTables, reportLists } from './recordData';
import type { ProjectRecordsResponse, UnitToolResult } from './unitApi';

vi.mock('../../lib/project', async (original) => {
  const real = await original<typeof import('../../lib/project')>();
  const { jobProject: plant } = await import('../../../../shared/place/job');
  const { SAMPLE_JOB: job } = await import('../../../../shared/place/sample');
  return { ...real, useProject: () => ({ state: 'ready', project: plant(job) }) };
});
// The picture needs a browser to measure; the test reads what the page asks of it.
vi.mock('./parts', async (original) => {
  const real = await original<typeof import('./parts')>();
  return { ...real, ScenePicture: (props: { maxH?: number | 'css' }) => h('div', { 'data-maxh': String(props.maxH) }) };
});

const { RecordsPage } = await import('./Records');
const { DropOffWide } = await import('./DropOff');
const { dropOffView } = await import('./state');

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
    expect(acts.heads).toEqual([REC.p6Activity, REC.starts]);
    expect(acts.heads[0]?.en).toBe('P6 activity');
    expect(acts.rows[0]?.cells).toEqual(['Set chillers, Level 3', '12 Dec']);
    const withIds: BuyerRecords = { ...SAMPLE_JOB.records, p6_activities: SAMPLE_JOB.records.p6_activities.map((a, i) => ({ ...a, id: `A${i + 1}` })) };
    const withId = table(responseOf(withIds), 'activities');
    expect(withId.heads).toEqual([REC.yourId, REC.p6Activity, REC.starts]);
    expect(withId.rows[0]?.cells).toEqual(['A1', 'Set chillers, Level 3', '12 Dec']);
  });

  it('both languages', () => {
    const orders = table(responseOf(SAMPLE_JOB.records), 'orders', 'hi');
    const ch02 = orders.rows.find((r) => r.cells[0] === 'PO 1045 लाइन 3');
    expect(ch02).toBeDefined();
    expect(ch02?.cells[4]).toBe('Set chillers, Level 4, 14 दिसंबर');
    expect(ch02?.cells[1]).toBe('चिलर');
    expect(orders.rows.find((r) => r.id === 'PO 1045 line 2')?.cells[1]).toBe('चिलर');
    const deliveries = table(responseOf(SAMPLE_JOB.records), 'deliveries', 'hi');
    expect(deliveries.rows.find((r) => r.id === 'D-014')?.cells).toEqual(['D-014', 'PO 1045 लाइन 3', '14 दिसंबर', 'पैड P-2, लेवल 4']);
    const units = table(responseOf(SAMPLE_JOB.records), 'units', 'hi');
    expect(units.rows.find((r) => r.id === 'CH-01')?.cells).toEqual(['CH-01', 'चिलर', 'पैड P-1, लेवल 3']);
    expect(table(responseOf(SAMPLE_JOB.records), 'units').rows.find((r) => r.id === 'CH-01')?.cells[2]).toBe('Pad P-1, Level 3');
  });

  it('leaves a record that is not there empty, and an unlinked order line has its words', () => {
    const orders = table(responseOf(SAMPLE_JOB.records), 'orders');
    const tx = orders.rows.find((r) => r.id === 'PO 1088 line 1');
    expect(tx?.cells).toEqual(['PO 1088 line 1', '', 'TX-01', '', '', 'D-025']);
  });

  it('the deliveries table has the buyer\'s Dropoff Location, with the pad and level of the row', () => {
    const deliveries = table(responseOf(SAMPLE_JOB.records), 'deliveries');
    expect(deliveries.heads.map((x) => x.en)).toEqual(['Delivery', 'Order line', 'Booked for', 'Dropoff Location']);
    expect(deliveries.heads[3]?.hi).toBe('Dropoff Location');
    expect(deliveries.rows.find((r) => r.id === 'D-013')?.cells[3]).toBe('Pad P-1, Level 3');
    const written: BuyerRecords = { ...SAMPLE_JOB.records, deliveries: SAMPLE_JOB.records.deliveries.map((d) => (d.id === 'D-013' ? { ...d, dropoff_location: 'North yard' } : d)) };
    expect(table(responseOf(written), 'deliveries').rows.find((r) => r.id === 'D-013')?.cells[3]).toBe('North yard');
  });

  it('the order-line table has the Unit and the Submittal, with the day it is required on the job', () => {
    const orders = table(responseOf(SAMPLE_JOB.records), 'orders');
    expect(orders.heads.map((x) => x.en)).toEqual(['Your id', 'Item', 'Unit', 'Submittal', 'Activity', 'Delivery']);
    const line3 = orders.rows.find((r) => r.id === 'PO 1045 line 3');
    expect(line3?.cells[2]).toBe('CH-02');
    expect(line3?.cells[3]).toBe('approved, revision B. ROJ 14 Dec');
    const line2 = orders.rows.find((r) => r.id === 'PO 1045 line 2');
    expect(line2?.cells[2]).toBe('CH-01');
    expect(line2?.cells[3]).toBe('approved, revision B');
    const hi = table(responseOf(SAMPLE_JOB.records), 'orders', 'hi').rows.find((r) => r.id === 'PO 1045 line 3');
    expect(hi?.cells[3]).toBe('मंज़ूर, रिविज़न B। ROJ 14 दिसंबर');
  });
});

function renderRecords(sample: boolean, lang: UiLanguage = 'en'): string {
  const response = { ...responseOf(SAMPLE_JOB.records), sample, source: sample ? 'examples/plant-building/job.json' : 'job-records.csv' };
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: h(RecordsPage, { projectId: SAMPLE_JOB.id, response }) }));
}

describe('the records page', () => {
  it('says no Sample data tag for the sample job and prints no path of the repository', () => {
    const html = renderRecords(true);
    expect(html).not.toContain('Sample data');
    expect(html).not.toContain('सैंपल डेटा');
    expect(html).not.toContain('examples/plant-building');
  });

  it('a job that is not the sample keeps its source line', () => {
    const html = renderRecords(false);
    expect(html).toContain('From job-records.csv');
    expect(html).not.toContain('Sample data');
  });
});

describe('the wide drop-off page', () => {
  const AT = '2026-12-09T09:00:00.000Z';
  const { records, equipment, spec } = SAMPLE_JOB;
  const place: Place = { status: 'placed', basis: 'placed_by_geometry', sheet: 'floor-3', level: 3, aimAt: 'unit', pad: { id: 'P-1', level: 3 } };
  const proposal: Proposal = { kind: 'drop_off_not_free', delivery: 'D-013', pad: 'P-1', standingUnit: 'G-01', bookedUnit: 'CH-01', bookedDate: '2026-12-12' };
  const plate = readPlate(REPLY_G01, REPLY_SIZE);
  const planned = plannedAtPad(equipment, records, 'P-1');
  const d = decideUnit({ place, plate, planned, records, equipment, spec });
  const check: UnitCheck = {
    id: 'u1', createdAt: AT, projectId: 'plant-sample', projectName: 'Plant building', sample: true, aim: [0.5, 0.5], aimAt: 'unit',
    outcome: d.outcome, place, plate, candidates: d.candidates, compared: d.compared, nearest: d.nearest, proposals: [proposal], withdrew: [],
    recordsFrom: 'sample_job', mode: 'live', model: 'gemini-3.5-flash', usage: { calls: 1, inputTokens: 0, outputTokens: 0, cachedTokens: 0 } as UnitCheck['usage'],
    durationMs: 100, appVersion: 'test', width: 2000, height: 1500, hashes: { photo: 'h' }, images: { photo: 'p' },
    ...(planned ? { planned } : {}),
    ...(d.unit ? { unit: d.unit } : {}),
  };
  const view = dropOffView(check);
  if (view === undefined || view.state === 'unloaded') throw new Error('The view of the raised proposal was not drawn.');
  const handoff = { value: { handoffs: [{ proposal: { kind: 'drop_off_not_free' }, type: 'dropoff_conflict' }] } as unknown as UnitToolResult, retry: () => undefined };
  const draw = (lang: UiLanguage) =>
    renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: h(DropOffWide, { holder: check, view, later: undefined, handoff, onChange: () => undefined }) }));

  it('draws the picture with a height of its own', () => {
    expect(draw('en')).toContain('data-maxh="360"');
  });

  it('puts the two buttons before what an agent receives', () => {
    const html = draw('en');
    const approve = html.indexOf('>Approve<');
    const dismiss = html.indexOf('>Dismiss<');
    const agent = html.indexOf('What an agent receives');
    expect(approve).toBeGreaterThan(-1);
    expect(dismiss).toBeGreaterThan(approve);
    expect(agent).toBeGreaterThan(dismiss);
  });

  it('says the booking in the buyer\'s label, then the booked day', () => {
    expect(draw('en')).toContain('Dropoff Location: pad P-1, Level 3. Booked 12 Dec.');
    expect(draw('hi')).toContain('Dropoff Location: पैड P-1, लेवल 3। 12 दिसंबर को बुक।');
  });
});
