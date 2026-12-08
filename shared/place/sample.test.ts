import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { equipmentElements, validateEquipment } from '../equipment.js';
import { frameLevels, validateSpec } from '../frame.js';
import { linkReport, orderLineId } from '../records.js';
import { parseJobFile } from './job.js';
import { PLANT_PROJECT_ID, SAMPLE_JOB, boxOnTableMm } from './sample.js';

const fileUrl = new URL('../../examples/plant-building/job.json', import.meta.url);

/** A short list of real maker names that must never appear in the sample. */
const MAKERS = ['carrier', 'trane', 'daikin', 'cummins', 'caterpillar', 'kirloskar', 'siemens', 'schneider', 'abb', 'hitachi', 'mitsubishi', 'york', 'johnson controls', 'kohler', 'generac', 'honeywell', 'blue star', 'voltas', 'lg', 'samsung'];

describe('the sample job', () => {
  it('the file in examples/ is the constant', () => {
    const parsed = JSON.parse(readFileSync(fileUrl, 'utf8'));
    expect(parsed).toEqual(SAMPLE_JOB);
    expect(parseJobFile(parsed).ok).toBe(true);
    expect(SAMPLE_JOB.id).toBe(PLANT_PROJECT_ID);
  });

  it('holds exactly the story', () => {
    const { equipment, records, tableBoxes } = SAMPLE_JOB;
    expect(equipment.units.map((u) => u.tag)).toEqual(['CH-01', 'CH-02', 'G-01', 'AH-01', 'AH-02', 'TX-01']);
    expect(equipment.pads.map((p) => p.id)).toEqual(['P-1', 'P-2', 'P-3', 'P-4', 'P-5', 'P-7']);
    expect(equipment.pads.filter((p) => p.level === 3).map((p) => p.id)).toEqual(['P-1', 'P-3', 'P-4']);
    expect(equipment.pads.find((p) => p.id === 'P-2')?.level).toBe(4);
    expect(equipment.rooms.map((r) => r.level)).toEqual([1, 3, 4]);
    const lines = records.purchase_orders.flatMap((po) => po.lines.map((l) => orderLineId(po.number, l.line)));
    expect(lines).toEqual(['PO 1045 line 2', 'PO 1045 line 3', 'PO 1052 line 1', 'PO 1061 line 1', 'PO 1061 line 2', 'PO 1088 line 1']);
    expect(records.deliveries.map((d) => d.id)).toEqual(['D-013', 'D-014', 'D-017', 'D-019', 'D-020', 'D-025']);
    expect(records.deliveries.map((d) => d.date)).toEqual(['2026-12-12', '2026-12-14', '2026-12-16', '2026-12-18', '2026-12-20', '2026-12-22']);
    expect(records.submittals).toHaveLength(4);
    expect(records.p6_activities).toHaveLength(4);
    const serials = records.purchase_orders[0]!.lines.map((l) => l.serial!);
    expect(serials[0]!.slice(0, -2)).toBe(serials[1]!.slice(0, -2));
    expect(serials[0]).not.toBe(serials[1]);
    expect(tableBoxes).toHaveLength(7);
    const last = tableBoxes![6]!;
    expect(last.unit).toBeUndefined();
    expect(last.plate).toEqual(['WC-350-B', 'K24-09914']);
  });

  it('is marked as a sample and names no maker', () => {
    expect(SAMPLE_JOB.sample).toBe(true);
    expect(SAMPLE_JOB.records.sample).toBe(true);
    for (const u of SAMPLE_JOB.equipment.units) expect(u.model).toMatch(/^[A-Z]{2}-\d{3}-[A-D]$/);
    for (const po of SAMPLE_JOB.records.purchase_orders) {
      for (const l of po.lines) {
        expect(l.model).toMatch(/^[A-Z]{2}-\d{3}-[A-D]$/);
        expect(l.serial).toMatch(/^[A-Z]\d{2}-\d{5}$/);
      }
    }
    const text = readFileSync(fileUrl, 'utf8').toLowerCase();
    for (const maker of MAKERS) expect(new RegExp(`\\b${maker}\\b`).test(text), maker).toBe(false);
  });

  it('can be built', () => {
    expect(() => validateSpec(SAMPLE_JOB.spec)).not.toThrow();
    expect(() => validateEquipment(SAMPLE_JOB.spec, SAMPLE_JOB.equipment)).not.toThrow();
    expect(equipmentElements(SAMPLE_JOB.spec, SAMPLE_JOB.equipment)).toHaveLength(12);
    expect(frameLevels(SAMPLE_JOB.spec)[3]).toBe(13.95);
  });

  it('links as the story says', () => {
    const report = linkReport(SAMPLE_JOB.records, SAMPLE_JOB.equipment);
    expect(report.orderLines).toBe(6);
    expect(report.linkedToDelivery).toBe(6);
    expect(report.noDelivery).toEqual([]);
    expect(report.unitsWithoutPad).toEqual([]);
    expect(report.unitsWithoutOrderLine).toEqual([]);
    expect(report.unitsWithoutSubmittal).toEqual(['AH-02', 'TX-01']);
    expect(report.unitsWithoutActivity).toEqual(['AH-02', 'TX-01']);
    expect(report.deliveriesWithoutPad).toEqual([]);
    expect(report.submittalsNotApproved).toEqual([]);
  });

  it('gives the box sizes of the table', () => {
    const box = (label: string) => SAMPLE_JOB.tableBoxes!.find((b) => b.label === label)!;
    expect(boxOnTableMm(box('CH-01'))).toEqual([90, 30, 40]);
    expect(boxOnTableMm(box('G-01'))).toEqual([102, 44, 48]);
    expect(boxOnTableMm(box('AH-01'))).toEqual([60, 36, 36]);
    expect(boxOnTableMm(box('TX-01'))).toEqual([48, 32, 44]);
  });

  it('a job file with a problem is refused with typed problems', () => {
    const bad = parseJobFile({ ...SAMPLE_JOB, id: 'Bad Id' });
    expect(bad.ok).toBe(false);
    const dup = parseJobFile({ ...SAMPLE_JOB, equipment: { ...SAMPLE_JOB.equipment, pads: [...SAMPLE_JOB.equipment.pads, SAMPLE_JOB.equipment.pads[0]] } });
    expect(dup.ok).toBe(false);
    if (!dup.ok) expect(dup.problems[0]?.path).toBe('equipment');
  });
});
