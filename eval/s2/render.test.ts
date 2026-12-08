import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { focalLength35 } from '../../server/photo/exif.js';
import { projectPoint } from '../../server/render/raster.js';
import { planS2 } from './plan.js';
import { renderS2 } from './render.js';
import { anchor, cameraOf, floorY, print } from './view.js';

function firstPlan() {
  const plan = planS2(7)[0];
  if (plan === undefined) throw new Error('planS2 gave no plan.');
  return { box: plan.box, view: { ...plan.view, width: 640, height: 480 } };
}

describe('the rendered picture of a plan', () => {
  it('draws the picture a plan describes', async () => {
    const jpeg = await renderS2(firstPlan());
    const meta = await sharp(jpeg).metadata();
    expect(meta.format).toBe('jpeg');
    expect(meta.width).toBe(640);
    expect(meta.height).toBe(480);
    expect(focalLength35(meta.exif)).toBe(26);
  });

  it('draws the same bytes for the same plan', async () => {
    const plan = firstPlan();
    const a = await renderS2(plan);
    const b = await renderS2(plan);
    expect(a.equals(b)).toBe(true);
  });

  it('the code is in the picture', async () => {
    const plan = firstPlan();
    const camera = cameraOf(plan.box, plan.view);
    const { data, info } = await sharp(await renderS2(plan)).greyscale().raw().toBuffer({ resolveWithObject: true });
    const grey = (x: number, y: number): number => data[Math.round(y) * info.width + Math.round(x)] ?? 0;
    // Model metres on the table for one millimetre on the paper.
    const perMm = anchor.scaleDown / 1000;
    const cx = print.code.x + print.code.width / 2;
    const cy = print.code.y + print.code.height / 2;
    const [px, , pz] = anchor.position;
    const centre = projectPoint(camera, [px, floorY, pz]);
    expect(centre).toBeDefined();
    // 20 mm on the paper outside each side of the clear border, as far as the picture holds it.
    const clear = print.codeClear;
    const outside: [number, number][] = [
      [clear.x + clear.width + 20, cy],
      [clear.x - 20, cy],
      [cx, clear.y + clear.height + 20],
      [cx, clear.y - 20],
    ];
    const ends = outside
      .map(([x, y]) => projectPoint(camera, [px + (x - cx) * perMm, floorY, pz + (y - cy) * perMm]))
      .filter((p): p is [number, number] => p !== undefined && p[0] >= 0 && p[0] < info.width && p[1] >= 0 && p[1] < info.height);
    expect(ends.length).toBeGreaterThan(0);
    const end = ends[0] as [number, number];
    const from = centre as [number, number];
    const steps = 200;
    const along: number[] = [];
    for (let i = 0; i <= steps; i++) along.push(grey(from[0] + ((end[0] - from[0]) * i) / steps, from[1] + ((end[1] - from[1]) * i) / steps));
    expect(Math.max(...along) - Math.min(...along)).toBeGreaterThan(60);
  });
});
