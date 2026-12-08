import { beforeAll, describe, expect, it } from 'vitest';
import { demoProject } from '../../shared/demo.js';
import { jobProject } from '../../shared/place/job.js';
import type { Placed } from '../../shared/place/place.js';
import { SAMPLE_JOB } from '../../shared/place/sample.js';
import type { BuyerRecords } from '../../shared/records.js';
import type { Anchor } from '../../shared/types.js';
import { type Camera, projectPoint } from '../render/raster.js';
import { standCamera, syntheticPhoto } from '../render/synthetic.js';
import { MemoryStore } from '../store.js';
import { placeFromPhoto } from './place.js';
import { boxOfUnit, tableCamera, tabletopPhoto } from './tabletop.js';

/**
 * Place from one photograph, on pictures drawn from cameras whose pose is known exactly, so the
 * spot can be compared with the truth. No model is asked and nothing is stored.
 */

const job = jobProject(SAMPLE_JOB);
const f3 = job.anchors.find((a) => a.id === 'F3') as Anchor;
const equipment = job.equipment;
if (!f3 || !equipment) throw new Error('the sample job has no floor sheet F3 or no equipment list');
const FLOOR = f3.position[1];
const store = new MemoryStore();

const view = { target: [f3.position[0] - 2, f3.position[2] - 1] as [number, number], azimuthDeg: 0, width: 1600, height: 1200 };
const tableAt = (onTableM: number, elevationDeg: number): Camera => tableCamera(job, f3, { ...view, onTableM, elevationDeg });
const main = tableAt(0.6, 60);

/** Where a point on the floor lies in a picture, as fractions of it. */
function fractionsOf(camera: Camera, x: number, z: number): [number, number] {
  const at = projectPoint(camera, [x, FLOOR, z]);
  if (!at) throw new Error('the point is not in the picture');
  return [at[0] / camera.width, at[1] / camera.height];
}

const photos: Record<string, Buffer> = {};
beforeAll(async () => {
  photos.withBox = (await tabletopPhoto({ project: job, anchor: f3, camera: main, boxes: [boxOfUnit(equipment, 'CH-02', 'P-1')] })).jpeg;
  photos.empty = (await tabletopPhoto({ project: job, anchor: f3, camera: main })).jpeg;
  photos.noSheet = (await tabletopPhoto({ project: job, anchor: f3, camera: main, noSheet: true })).jpeg;
  photos.covered = (await tabletopPhoto({ project: job, anchor: f3, camera: main, codeCovered: true })).jpeg;
  photos.low = (await tabletopPhoto({ project: job, anchor: f3, camera: tableAt(0.4, 15) })).jpeg;
  photos.far = (await tabletopPhoto({ project: job, anchor: f3, camera: tableAt(1.6, 60) })).jpeg;
  const demo = demoProject();
  const p1 = demo.anchors.find((a) => a.id === 'P1') as Anchor;
  photos.demoSheet = (await syntheticPhoto({ project: demo, camera: standCamera(p1, 1600, 1200), sheets: [{ anchor: p1, link: `https://setout.test/a/${demo.id}/${p1.id}` }] })).jpeg;
}, 300_000);

const need = (name: string): Buffer => {
  const photo = photos[name];
  if (!photo) throw new Error(`the picture ${name} was not drawn`);
  return photo;
};

const p1 = equipment.pads.find((p) => p.id === 'P-1');
const p3 = equipment.pads.find((p) => p.id === 'P-3');
if (!p1 || !p3) throw new Error('the sample job has no pads P-1 and P-3');

describe('place from one photograph', () => {
  it('states the pad the phone is aimed at, and what is planned there', async () => {
    const result = await placeFromPhoto({ store }, { projectId: 'plant-sample', photo: need('withBox'), aim: fractionsOf(main, p1.x, p1.z) });
    if (!result.ok) throw new Error(result.message);
    const { answer } = result;
    expect(answer).toMatchObject({ projectId: 'plant-sample', sample: true, modelCalls: 0, place: { status: 'placed', level: 3, room: 'Level 3 plant room', pad: { id: 'P-1', level: 3 } } });
    const place = answer.place as Placed;
    expect(Math.hypot((place.spot?.x ?? 99) - p1.x, (place.spot?.z ?? 99) - p1.z)).toBeLessThan(0.05);
    expect(answer.planned?.unit?.tag).toBe('CH-01');
    expect(answer.planned?.records?.orderLine?.id).toBe('PO 1045 line 2');
    expect(answer.planned?.records?.delivery?.id).toBe('D-013');
    expect(answer.planned?.records?.submittal?.revision).toBe('B');
    expect(answer.pose).toMatchObject({ sheet: 'F3', focalSource: 'default', cornersRefined: true });
    expect(answer.pose?.onTableM).toBeCloseTo(0.6, 1);
    // The camera looks at a point a little off the code, so its angle over the paper is near 60, not exactly 60.
    expect(Math.abs((answer.pose?.elevationDeg ?? 0) - 60)).toBeLessThan(3);
    expect(result.located?.anchor.id).toBe('F3');
  });

  it('answers the empty-pad case without a model', async () => {
    const result = await placeFromPhoto({ store }, { projectId: 'plant-sample', photo: need('empty'), aim: fractionsOf(main, p3.x, p3.z) });
    if (!result.ok) throw new Error(result.message);
    expect(result.answer.modelCalls).toBe(0);
    expect(result.answer.place).toMatchObject({ status: 'placed', pad: { id: 'P-3' } });
    expect(result.answer.planned?.unit?.tag).toBe('G-01');
    expect(result.answer.planned?.records?.orderLine?.id).toBe('PO 1052 line 1');
    expect(result.answer.planned?.records?.delivery).toMatchObject({ id: 'D-017', date: '2026-12-16' });
    expect(result.answer.planned?.records?.submittal?.revision).toBe('A');
  });

  it('uses the records it is given', async () => {
    // Line 3 is CH-02's, which stands on a pad of Level 4 and so is not on this sheet; line 2, CH-01's, shows the sent rows are the ones used.
    const sent: BuyerRecords = JSON.parse(JSON.stringify(SAMPLE_JOB.records));
    const order = sent.purchase_orders.find((o) => o.number === 'PO 1045');
    const three = order?.lines.find((l) => l.line === 3);
    const two = order?.lines.find((l) => l.line === 2);
    if (!three || !two) throw new Error('the sample job has no PO 1045 lines 2 and 3');
    three.serial = 'K24-O7731';
    two.serial = 'K24-O7729';
    const result = await placeFromPhoto({ store }, { projectId: 'plant-sample', photo: need('withBox'), aim: fractionsOf(main, p1.x, p1.z), records: sent });
    if (!result.ok) throw new Error(result.message);
    expect(result.answer.planned?.records?.orderLine).toMatchObject({ id: 'PO 1045 line 2', row: { serial: 'K24-O7729' } });
    expect(SAMPLE_JOB.records.purchase_orders[0]?.lines[0]?.serial).toBe('K24-07729');
  });

  it('cannot place without a sheet, and says which way', async () => {
    for (const name of ['noSheet', 'covered']) {
      const result = await placeFromPhoto({ store }, { projectId: 'plant-sample', photo: need(name) });
      expect(result, name).toMatchObject({ ok: true, answer: { modelCalls: 0, place: { status: 'cannot_place', reason: 'no_sheet_in_view', detail: 'no_code' } } });
      if (result.ok) expect(result.answer.planned).toBeUndefined();
    }
    const other = await placeFromPhoto({ store }, { projectId: 'plant-sample', photo: need('demoSheet') });
    expect(other).toMatchObject({ ok: true, answer: { place: { status: 'cannot_place', reason: 'no_sheet_in_view', detail: 'other_project' } } });
  });

  it('turns an untrusted pose into a reason', async () => {
    const low = await placeFromPhoto({ store }, { projectId: 'plant-sample', photo: need('low') });
    // The decoder cannot read the code from 12 degrees, so the low view is 15, under the 20 the flat rule asks for.
    expect(low).toMatchObject({ ok: true, answer: { place: { status: 'cannot_place', reason: 'view_too_low', detail: 'too_low' } } });
    const far = await placeFromPhoto({ store }, { projectId: 'plant-sample', photo: need('far') });
    expect(far).toMatchObject({ ok: true, answer: { place: { status: 'cannot_place', reason: 'code_too_small', detail: 'code_too_small' } } });
  });

  it('refuses what is not a question it can answer', async () => {
    const photo = need('empty');
    expect(await placeFromPhoto({ store }, { projectId: 'shanti-a', photo })).toMatchObject({
      ok: false,
      reason: 'no_floor_sheet_in_project',
      message: 'This project has no floor sheet, so nothing can be placed by position.',
    });
    expect(await placeFromPhoto({ store }, { projectId: 'nope', photo })).toMatchObject({ ok: false, reason: 'no_project' });
    expect(await placeFromPhoto({ store }, { projectId: 'plant-sample', photo: Buffer.from('not a picture, only text') })).toMatchObject({ ok: false, reason: 'bad_photo' });
    expect(await placeFromPhoto({ store }, { projectId: 'plant-sample', photo, aim: [1.2, 0.5] })).toMatchObject({ ok: false, reason: 'bad_request' });
    expect(await placeFromPhoto({ store }, { projectId: 'plant-sample', photo, horizontalFovDeg: 5 })).toMatchObject({ ok: false, reason: 'bad_request' });
  });
});
