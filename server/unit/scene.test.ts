import { beforeAll, describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { jobProject } from '../../shared/place/job.js';
import { SAMPLE_JOB } from '../../shared/place/sample.js';
import type { Pt } from '../../shared/unit/types.js';
import { type Pixels, findCodes } from '../photo/find.js';
import { projectPoint } from '../render/raster.js';
import { sceneOf } from './scene.js';
import { type TablePhoto, tablePhoto } from './testing.js';

const project = jobProject(SAMPLE_JOB);
const pad1 = project.elements.find((e) => e.id === 'PAD-P-1');
if (!pad1) throw new Error('the sample job has no pad P-1');

function inside(hull: Pt[], [x, y]: Pt): boolean {
  let in_ = false;
  for (let i = 0, j = hull.length - 1; i < hull.length; j = i++) {
    const [xi, yi] = hull[i] as Pt;
    const [xj, yj] = hull[j] as Pt;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) in_ = !in_;
  }
  return in_;
}

async function pixelsOf(jpeg: Buffer): Promise<Pixels> {
  const { data, info } = await sharp(jpeg).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, rgba: new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength) };
}

let photo: TablePhoto;
beforeAll(async () => {
  photo = await tablePhoto('ch02-on-p1');
}, 60_000);

describe('the scene of a unit check', () => {
  it('every pad and planned unit of the floor, as the camera sees it', () => {
    const scene = sceneOf(project, 3, photo.camera, 'P-1');
    expect(scene.outlines.map((o) => o.id).sort()).toEqual(['PAD-P-1', 'PAD-P-3', 'PAD-P-4', 'UNIT-AH-01', 'UNIT-CH-01', 'UNIT-G-01']);
    for (const o of scene.outlines) {
      expect(o.hull.length, o.id).toBeGreaterThanOrEqual(3);
      expect(o.depth, o.id).toBeGreaterThan(0);
    }
    const labels = Object.fromEntries(scene.outlines.map((o) => [o.id, [o.kind, o.label]]));
    expect(labels['PAD-P-3']).toEqual(['pad', 'P-3']);
    expect(labels['UNIT-G-01']).toEqual(['unit', 'G-01']);
    // Nothing of Level 4, and no CH-03.
    expect(scene.outlines.some((o) => ['PAD-P-2', 'PAD-P-5', 'UNIT-CH-02', 'UNIT-AH-02', 'UNIT-CH-03'].includes(o.id))).toBe(false);
    const p1 = scene.outlines.find((o) => o.id === 'PAD-P-1');
    expect(scene.padHull).toEqual(p1?.hull);
    expect(sceneOf(project, 3, photo.camera).padHull).toBeUndefined();
  });

  it('the centre of a pad lies inside its hull', () => {
    const scene = sceneOf(project, 3, photo.camera);
    const hull = scene.outlines.find((o) => o.id === 'PAD-P-1')?.hull;
    const [x, y] = projectPoint(photo.camera, [3.45, pad1.center[1], 5.85]) ?? [];
    if (!hull || x === undefined || y === undefined) throw new Error('P-1 is not in the picture');
    expect(inside(hull, [x / photo.camera.width, y / photo.camera.height])).toBe(true);
  });

  it('the test pictures are what they say', async () => {
    const bare = await tablePhoto('no-sheet');
    expect([...findCodes(await pixelsOf(bare.jpeg))]).toEqual([]);
    expect([...findCodes(await pixelsOf(photo.jpeg))]).toHaveLength(1);
    const g01 = await tablePhoto('g01-on-p3');
    const floorY = project.anchors.find((a) => a.id === 'F3')?.position[1];
    if (floorY === undefined) throw new Error('the sample job has no floor sheet F3');
    const top = projectPoint(g01.camera, [3.45, floorY + 2.4, 2.8]);
    if (!top) throw new Error('the top of G-01 is not in the picture');
    expect(g01.aim[0]).toBeCloseTo(top[0] / g01.camera.width, 6);
    expect(g01.aim[1]).toBeCloseTo(top[1] / g01.camera.height, 6);
    for (const v of g01.aim) {
      expect(v).toBeGreaterThan(0);
      expect(v).toBeLessThan(1);
    }
  }, 60_000);
});
