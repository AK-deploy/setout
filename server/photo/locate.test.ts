import { beforeAll, describe, expect, it } from 'vitest';
import { demoProject } from '../../shared/demo.js';
import { jobProject } from '../../shared/place/job.js';
import { SAMPLE_JOB } from '../../shared/place/sample.js';
import { rotationAngle } from '../../shared/pose/linalg.js';
import type { Anchor } from '../../shared/types.js';
import { type Camera, cameraPosition, projectPoint } from '../render/raster.js';
import { standCamera, syntheticPhoto } from '../render/synthetic.js';
import { focalPixelsFrom35 } from './exif.js';
import { type Decoded, decodePhoto, locateSheet } from './locate.js';
import { boxOfUnit, tableCamera, tabletopPhoto } from './tabletop.js';

/**
 * Finding a sheet in a photograph and solving the camera, asked for an upright sheet or for a
 * floor sheet. Pictures are drawn from cameras we know, so the recovered camera is compared with
 * the true one: a best case (no lens distortion, flat paper), proving the geometry and the plumbing.
 */

const job = jobProject(SAMPLE_JOB);
const f3 = job.anchors.find((a) => a.id === 'F3') as Anchor;
const equipment = job.equipment;
if (!f3 || !equipment) throw new Error('the sample job has no floor sheet F3 or no equipment list');
const pad = boxOfUnit(equipment, 'CH-01', 'P-1');

const demo = demoProject();
const demoAnchor = (id: string): Anchor => demo.anchors.find((a) => a.id === id) as Anchor;

const target: [number, number] = [f3.position[0] - 2, f3.position[2] - 1];
const tableAt = (width: number, height: number, onTableM = 0.6, elevationDeg = 50, f?: number): Camera => tableCamera(job, f3, { target, onTableM, elevationDeg, azimuthDeg: 0, width, height, f });

async function decoded(jpeg: Buffer): Promise<Decoded> {
  const result = await decodePhoto(jpeg);
  if ('ok' in result) throw new Error(result.message);
  return result;
}

const photos: { small?: Decoded; large?: Decoded; low?: Decoded; far?: Decoded } = {};
// The large picture is written with the focal length a phone would, so its camera has the focal length that EXIF value means.
const cameras: { small: Camera; large: Camera } = { small: tableAt(1600, 1200), large: tableAt(4000, 3000, 0.6, 50, focalPixelsFrom35(26, 4000, 3000)) };
beforeAll(async () => {
  photos.small = await decoded((await tabletopPhoto({ project: job, anchor: f3, camera: cameras.small, boxes: [pad] })).jpeg);
  photos.large = await decoded((await tabletopPhoto({ project: job, anchor: f3, camera: cameras.large, focalLength35: 26 })).jpeg);
  photos.low = await decoded((await tabletopPhoto({ project: job, anchor: f3, camera: tableAt(1600, 1200, 0.4, 15) })).jpeg);
  // From so far that the code is under 56 px across.
  photos.far = await decoded((await tabletopPhoto({ project: job, anchor: f3, camera: tableAt(1600, 1200, 1.6, 60) })).jpeg);
}, 240_000);

const need = (d: Decoded | undefined): Decoded => {
  if (!d) throw new Error('the photograph was not drawn');
  return d;
};

describe('the floor sheet in a picture of the table', () => {
  it('finds the floor sheet in a picture of the table and recovers the camera', () => {
    for (const [name, truth] of [['small', cameras.small], ['large', cameras.large]] as const) {
      const found = locateSheet(job, need(photos[name]), { want: 'floor' });
      if (!found.ok) throw new Error(`${name}: ${found.reason}: ${found.message}`);
      const { located } = found;
      expect(located.anchor.id, name).toBe('F3');
      expect(located.lie, name).toBe('flat');
      expect(located.width).toBe(truth.width);
      expect(located.height).toBe(truth.height);
      if (name === 'large') expect(located.focalSource).toBe('exif');
      // A quarter of a degree and 15 cm in model metres is 3 mm on the table, half a percent of the distance.
      expect((rotationAngle(truth.r, located.camera.r) * 180) / Math.PI, name).toBeLessThan(0.25);
      const a = cameraPosition(located.camera);
      const b = cameraPosition(truth);
      expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), name).toBeLessThan(0.15);
      // The centre of pad P-1 lands where the true camera puts it.
      const centre: [number, number, number] = [pad.x, f3.position[1], pad.z];
      const there = projectPoint(truth, centre);
      const here = projectPoint(located.camera, centre);
      if (!there || !here) throw new Error('the pad is not in the picture');
      expect(Math.hypot(there[0] - here[0], there[1] - here[1]), name).toBeLessThan(2);
    }
  });

  it('lifts the desk-sheet refusal for the floor sheet only', async () => {
    const table = need(photos.small);
    expect(locateSheet(job, table, { want: 'upright' })).toMatchObject({ ok: false, reason: 'floor_sheet', message: 'Sheet F3 is a floor sheet, which lays one floor on a table at 1:50. Photograph one of the sheets fixed on site.' });

    // A demo-site photo whose only code is D1's link, and one with P1.
    const d1 = demoAnchor('D1');
    const p1 = demoAnchor('P1');
    const link = (id: string) => `https://setout.test/a/${demo.id}/${id}`;
    const withD1 = await decoded((await syntheticPhoto({ project: demo, camera: standCamera(p1, 1600, 1200), sheets: [{ anchor: p1, link: link(d1.id) }] })).jpeg);
    expect(locateSheet(demo, withD1, { want: 'upright' })).toMatchObject({ ok: false, reason: 'desk_sheet' });
    expect(locateSheet(demo, withD1, { want: 'floor' })).toMatchObject({
      ok: false,
      reason: 'not_a_floor_sheet',
      message: 'Sheet D1 is not a floor sheet. Photograph the floor sheet lying on the table.',
    });

    const withP1 = await decoded((await syntheticPhoto({ project: demo, camera: standCamera(p1, 1600, 1200), sheets: [{ anchor: p1, link: link(p1.id) }] })).jpeg);
    const upright = locateSheet(demo, withP1, { want: 'upright' });
    expect(upright).toMatchObject({ ok: true, located: { lie: 'upright' } });
    expect(upright.ok && upright.located.anchor.id).toBe('P1');
    expect(locateSheet(demo, withP1, { want: 'floor' })).toMatchObject({
      ok: false,
      reason: 'not_a_floor_sheet',
      message: 'Sheet P1 is not a floor sheet. Photograph the floor sheet lying on the table.',
    });
    // The sheet asked for by name still comes after the kind of sheet.
    expect(locateSheet(demo, withP1, { want: 'upright', anchorId: 'P2' })).toMatchObject({ ok: false, reason: 'other_anchor' });
  }, 60_000);

  // The decoder cannot read the code from a view as low as 12 degrees, so the low view is 15 degrees (the phone is 16 degrees above the sheet), under the 20 the rule asks for.
  it('refuses a floor-sheet pose it cannot trust, with the reason', () => {
    expect(locateSheet(job, need(photos.low), { want: 'floor' })).toMatchObject({ ok: false, reason: 'pose_unreliable', detail: 'too_low' });
    const far = locateSheet(job, need(photos.far), { want: 'floor' });
    expect(far).toMatchObject({ ok: false, reason: 'pose_unreliable', detail: 'code_too_small' });
    expect(far.ok ? '' : far.message).toMatch(/^The camera position cannot be trusted from this photo: the code is only \d+ px across\. Stand closer/);
  });
});
