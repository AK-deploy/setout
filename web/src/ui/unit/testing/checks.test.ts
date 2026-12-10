import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dropOff, screenOf } from '../state';
import { decided, PLANT, SAMPLE } from './checks';

const padFile = new URL('../../draw/pad.ts', import.meta.url);

describe('sample unit checks', () => {
  it('the samples are what their names say', () => {
    expect(screenOf(SAMPLE.right)).toBe('right');
    expect(screenOf(SAMPLE.elsewhere)).toBe('elsewhere');
    expect(screenOf(SAMPLE.noOrder)).toBe('noOrder');
    expect(screenOf(SAMPLE.hidden)).toBe('cannotRead');
    expect(screenOf(SAMPLE.glare)).toBe('cannotRead');
    expect(screenOf(SAMPLE.noPlate)).toBe('cannotRead');
    expect(screenOf(SAMPLE.noSheet)).toBe('cannotPlace');
    expect(screenOf(SAMPLE.between)).toBe('cannotPlace');
    expect(screenOf(SAMPLE.noModel)).toBe('notAssessed');
    expect(screenOf(SAMPLE.pad)).toBe('pad');
    expect(screenOf(SAMPLE.reading)).toBe('reading');
    expect(SAMPLE.dropOff.outcome).toBe('right_model_planned_elsewhere');
    expect(dropOff(SAMPLE.dropOff)?.kind).toBe('drop_off_not_free');
  });

  it('they hold what the screens draw', () => {
    const right = SAMPLE.right;
    expect(right.unit?.tag).toBe('CH-01');
    expect(right.unitRecords?.orderLine?.id).toBe('PO 1045 line 2');
    expect(right.unitRecords?.orderLine?.row.serial).toBe('K24-07729');
    expect(right.unitRecords?.delivery).toMatchObject({ id: 'D-013', date: '2026-12-12' });
    expect(right.unitRecords?.submittal?.revision).toBe('B');
    expect(SAMPLE.elsewhere.unit).toMatchObject({ tag: 'CH-02', plannedPad: 'P-2', plannedLevel: 4 });
    expect(SAMPLE.noOrder.nearest).toHaveLength(2);
    expect(SAMPLE.noOrder.nearest.every((l) => l.field === 'model')).toBe(true);
    expect(SAMPLE.hidden.plate.readSoFar).toEqual({ model: 'WC-350-A', serial: 'K24-0' });
    expect(SAMPLE.hidden.plate.hidden).toBe('last');
    expect(SAMPLE.noPlate.plate).toEqual({ status: 'cannot_read', reason: 'no_plate_found' });
    expect(right.place.status === 'placed' ? right.place.spot : undefined).toEqual({ x: 3.45, z: 5.85 });
  });

  it('the project of the samples', () => {
    expect(PLANT.id).toBe('plant-sample');
    expect(PLANT.anchors.some((a) => a.id === 'F3')).toBe(true);
  });

  // Skipped while the draw workstream's web/src/ui/draw/pad.ts does not exist.
  it.skipIf(!existsSync(padFile))('the pad drawing of the right check has its pad hot', async () => {
    const mod = await import(/* @vite-ignore */ padFile.pathname);
    const drawing = mod.padDrawingOf(SAMPLE.right, PLANT);
    expect(drawing).toBeDefined();
    expect(drawing.hot).toBe('P-1');
  });

  it('a decision lands on the first proposal only', () => {
    const d = decided(SAMPLE.right, 'confirmed');
    expect(d.proposals[0]?.decision).toEqual({ verdict: 'confirmed', at: '2026-12-09T09:00:00.000Z' });
    expect(SAMPLE.right.proposals[0]?.decision).toBeUndefined();
  });
});
