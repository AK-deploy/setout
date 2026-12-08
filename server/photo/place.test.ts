import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, it } from 'vitest';
import { demoProject } from '../../shared/demo.js';
import { jobProject } from '../../shared/place/job.js';
import type { CannotPlace, Placed } from '../../shared/place/place.js';
import { SAMPLE_JOB } from '../../shared/place/sample.js';
import type { BuyerRecords } from '../../shared/records.js';
import type { Anchor } from '../../shared/types.js';
import { type Camera, projectPoint } from '../render/raster.js';
import { standCamera, syntheticPhoto } from '../render/synthetic.js';
import { MemoryStore } from '../store.js';
import { placeFromPhoto } from './place.js';
import { type BoxOnTable, boxOfUnit, tableCamera, tabletopPhoto } from './tabletop.js';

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

/** Where the top centre of a box lies in a picture, as fractions of it: what a person aims at when the mark is on a unit. */
function topFractions(camera: Camera, box: BoxOnTable): [number, number] {
  const at = projectPoint(camera, [box.x, FLOOR + box.size[2], box.z]);
  if (!at) throw new Error('the top of the box is not in the picture');
  return [at[0] / camera.width, at[1] / camera.height];
}

const chillerOnP1 = boxOfUnit(equipment, 'CH-01', 'P-1');
const twinOnP1 = boxOfUnit(equipment, 'CH-02', 'P-1');
const generatorOnP1 = boxOfUnit(equipment, 'G-01', 'P-1');
/** A chiller across the line between P-1 (to z 4.8) and P-3 (to z 4.2), seen from the west at 50 degrees. */
const acrossBox: BoxOnTable = { size: [4.5, 1.5, 2.0], x: 3.45, z: 4.5 };
const fromWest = tableCamera(job, f3, { ...view, target: [acrossBox.x, acrossBox.z], onTableM: 0.6, elevationDeg: 50, azimuthDeg: -90 });
/** A chiller on no pad: clear of P-3 and P-4. */
const offPadBox: BoxOnTable = { size: [4.5, 1.5, 2.0], x: 7.25, z: 2.8 };

const photos: Record<string, Buffer> = {};
beforeAll(async () => {
  photos.withBox = (await tabletopPhoto({ project: job, anchor: f3, camera: main, boxes: [twinOnP1] })).jpeg;
  photos.chiller = (await tabletopPhoto({ project: job, anchor: f3, camera: main, boxes: [chillerOnP1], focalLength35: 28 })).jpeg;
  photos.generator = (await tabletopPhoto({ project: job, anchor: f3, camera: main, boxes: [generatorOnP1] })).jpeg;
  photos.across = (await tabletopPhoto({ project: job, anchor: f3, camera: fromWest, boxes: [acrossBox] })).jpeg;
  photos.offPad = (await tabletopPhoto({ project: job, anchor: f3, camera: main, boxes: [offPadBox] })).jpeg;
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
    const result = await placeFromPhoto({ store }, { projectId: 'plant-sample', photo: need('withBox'), aim: topFractions(main, twinOnP1) });
    if (!result.ok) throw new Error(result.message);
    const { answer } = result;
    expect(answer).toMatchObject({ projectId: 'plant-sample', sample: true, modelCalls: 0, place: { status: 'placed', level: 3, room: 'Level 3 plant room', pad: { id: 'P-1', level: 3 } } });
    const place = answer.place as Placed;
    expect(Math.hypot((place.spot?.x ?? 99) - p1.x, (place.spot?.z ?? 99) - p1.z)).toBeLessThan(place.margin?.m ?? 0);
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

  it('right place: the unit planned on the pad, with the margin of this photograph', async () => {
    const aim = topFractions(main, chillerOnP1);
    const withExif = await placeFromPhoto({ store }, { projectId: 'plant-sample', photo: need('chiller'), aim });
    if (!withExif.ok) throw new Error(withExif.message);
    expect(withExif.answer.place).toMatchObject({ status: 'placed', pad: { id: 'P-1' }, margin: { focalSource: 'exif' } });
    expect((withExif.answer.place as Placed).margin?.m).toBeGreaterThan(0);
    expect(withExif.answer.pose?.focalSource).toBe('exif');
    expect(withExif.answer.planned?.unit?.tag).toBe('CH-01');
    // The same box in a picture with no focal length in it: the focal length is assumed, and that adds a part to the margin.
    const assumed = await placeFromPhoto({ store }, { projectId: 'plant-sample', photo: need('generator'), aim: topFractions(main, generatorOnP1) });
    if (!assumed.ok) throw new Error(assumed.message);
    const margin = (assumed.answer.place as Placed).margin;
    expect(margin?.focalSource).toBe('default');
    expect(margin?.focal).toBeGreaterThan(0);
  });

  it('another unit on the pad: still the pad it stands on', async () => {
    const twin = await placeFromPhoto({ store }, { projectId: 'plant-sample', photo: need('withBox'), aim: topFractions(main, twinOnP1) });
    if (!twin.ok) throw new Error(twin.message);
    expect(twin.answer.place).toMatchObject({ status: 'placed', pad: { id: 'P-1' } });
    const generator = await placeFromPhoto({ store }, { projectId: 'plant-sample', photo: need('generator'), aim: topFractions(main, generatorOnP1) });
    if (!generator.ok) throw new Error(generator.message);
    expect(generator.answer.place).toMatchObject({ status: 'placed', pad: { id: 'P-1' } });
  });

  it('between pads: cannot place, and names both', async () => {
    const result = await placeFromPhoto({ store }, { projectId: 'plant-sample', photo: need('across'), aim: topFractions(fromWest, acrossBox) });
    if (!result.ok) throw new Error(result.message);
    const place = result.answer.place as CannotPlace;
    expect(place).toMatchObject({ status: 'cannot_place', reason: 'between_two_pads', pads: ['P-1', 'P-3'] });
    expect(place.margin?.m).toBeGreaterThan(0);
    expect(result.answer.planned).toBeUndefined();
    expect(result.answer.modelCalls).toBe(0);
  });

  it('off every pad: the room, on no planned pad', async () => {
    const result = await placeFromPhoto({ store }, { projectId: 'plant-sample', photo: need('offPad'), aim: topFractions(main, offPadBox) });
    if (!result.ok) throw new Error(result.message);
    const place = result.answer.place as Placed;
    expect(place.status).toBe('placed');
    expect(place.pad).toBeUndefined();
    expect(place.room).toBe('Level 3 plant room');
    expect(result.answer.planned).toBeUndefined();
  });

  it('answers the empty-pad case without a model', async () => {
    const result = await placeFromPhoto({ store }, { projectId: 'plant-sample', photo: need('empty'), aim: fractionsOf(main, p3.x, p3.z), aimAt: 'pad' });
    if (!result.ok) throw new Error(result.message);
    expect(result.answer.modelCalls).toBe(0);
    expect(result.answer.place).toMatchObject({ status: 'placed', pad: { id: 'P-3' }, aimAt: 'pad' });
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
    const result = await placeFromPhoto({ store }, { projectId: 'plant-sample', photo: need('withBox'), aim: topFractions(main, twinOnP1), records: sent });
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

  it('the checked-in stills answer as they were drawn', async () => {
    const dir = new URL('../../examples/plant-building/', import.meta.url);
    const readme = await readFile(new URL('README.md', dir), 'utf8');
    const found = /Aim point: ([0-9.]+), ([0-9.]+)/.exec(readme);
    if (!found) throw new Error('the README of the stills gives no aim point');
    const aim: [number, number] = [Number(found[1]), Number(found[2])];
    const placed = await placeFromPhoto({ store }, { projectId: 'plant-sample', photo: await readFile(new URL('table-CH-01-on-P-1.jpg', dir)), aim });
    expect(placed).toMatchObject({ ok: true, answer: { modelCalls: 0, place: { status: 'placed', level: 3, pad: { id: 'P-1', level: 3 } } } });
    const bare = await placeFromPhoto({ store }, { projectId: 'plant-sample', photo: await readFile(new URL('table-no-sheet.jpg', dir)), aim });
    expect(bare).toMatchObject({ ok: true, answer: { place: { status: 'cannot_place', reason: 'no_sheet_in_view' } } });
  });
});
