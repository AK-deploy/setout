import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import { demoProject } from '../../shared/demo.js';
import type { Corners } from '../../shared/pose/pose.js';
import { type Camera, lookAt, projectPoint } from '../render/raster.js';
import { SYNTHETIC_ORIGIN, sheetAxes, standCamera, syntheticPhoto } from '../render/synthetic.js';
import { type Pixels, findCodes, luminance, shrink } from './find.js';
import { refineCorners } from './refine.js';

const project = demoProject();
const anchor = project.anchors[0];
if (!anchor?.stand) throw new Error('no anchor');
const link = `${SYNTHETIC_ORIGIN}/a/${project.id}/${anchor.id}`;

async function pixelsOf(jpeg: Buffer): Promise<Pixels> {
  const { data, info } = await sharp(jpeg).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, rgba: new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength) };
}

/** Where the corners of the anchor's code truly are in a picture from this camera. */
function trueCorners(camera: Camera): Corners {
  const { right, up } = sheetAxes(anchor as NonNullable<typeof anchor>);
  const h = (anchor?.codeSize ?? 0) / 2;
  const p = anchor?.position ?? [0, 0, 0];
  return ([[-1, 1], [1, 1], [1, -1], [-1, -1]] as const).map(([a, b]) => projectPoint(camera, [p[0] + a * h * right[0] + b * h * up[0], p[1] + a * h * right[1] + b * h * up[1], p[2] + a * h * right[2] + b * h * up[2]])) as Corners;
}

const worst = (found: Corners, truth: Corners) => Math.max(...found.map((p, i) => Math.hypot(p[0] - (truth[i] as [number, number])[0], p[1] - (truth[i] as [number, number])[1])));

let near: { pixels: Pixels; camera: Camera };
let small: { pixels: Pixels; camera: Camera };
beforeAll(async () => {
  const camera = standCamera(anchor, 1600, 1200);
  near = { pixels: await pixelsOf((await syntheticPhoto({ project, camera })).jpeg), camera };
  // A 12-megapixel photo from 5 m: the code is a fortieth of the frame's width.
  const { out } = sheetAxes(anchor);
  const eye = anchor.stand?.eye ?? [0, 0, 0];
  const far = lookAt([eye[0] + out[0] * 3.5, eye[1], eye[2] + out[2] * 3.5], anchor.stand?.target ?? [0, 0, 0], 3120, 4000, 3000);
  small = { pixels: await pixelsOf((await syntheticPhoto({ project, camera: far, supersample: 1 })).jpeg), camera: far };
}, 60_000);

describe('finding the code', () => {

  it('finds a sheet in the whole frame, once, with its corners in order', () => {
    const found = [...findCodes(near.pixels)];
    expect(found.map((f) => [f.text, f.via, f.version])).toEqual([[link, 'frame', 3]]);
    const corners = (found[0] as (typeof found)[number]).corners;
    // Top-left, top-right, bottom-right, bottom-left: good to a pixel or so.
    expect(worst(corners, trueCorners(near.camera))).toBeLessThan(2.5);
  });

  it('finds a small code in a large photo by looking at it in tiles', () => {
    const truth = trueCorners(small.camera);
    expect(Math.hypot(truth[1][0] - truth[0][0], truth[1][1] - truth[0][1])).toBeLessThan(115);
    const found = [...findCodes(small.pixels)];
    expect(found.map((f) => [f.text, f.via])).toEqual([[link, 'tile']]);
    expect(worst((found[0] as (typeof found)[number]).corners, truth)).toBeLessThan(2);
  }, 30_000);

  it('stops when its time is up instead of holding the server', () => {
    // A clock that jumps past the budget after the whole-frame passes: no tile is looked at.
    let calls = 0;
    const clock = () => (calls++ === 0 ? 0 : 10_000);
    expect([...findCodes(small.pixels, 5000, clock)]).toEqual([]);
    expect([...findCodes(near.pixels, 5000, clock)]).toHaveLength(1);
  }, 30_000);

  it('reduces a frame by averaging blocks, and weighs colours as the eye does', () => {
    const rgba = new Uint8ClampedArray(4 * 2 * 4);
    for (let i = 0; i < 8; i++) rgba.set(i % 4 < 2 ? [255, 0, 0, 255] : [0, 0, 255, 255], i * 4);
    const half = shrink({ width: 4, height: 2, rgba }, 2);
    expect([half.width, half.height, ...half.rgba]).toEqual([2, 1, 255, 0, 0, 255, 0, 0, 255, 255]);
    expect(shrink({ width: 4, height: 2, rgba }, 1).rgba).toBe(rgba);
    const grey = luminance({ width: 4, height: 2, rgba });
    expect(grey[0]).toBeGreaterThan(grey[2] as number);
    expect(luminance({ width: 1, height: 1, rgba: new Uint8ClampedArray([255, 255, 255, 255]) })[0]).toBe(255);
  });
});

describe('refining the corners', () => {
  /*
   * The decoder's corners are off by a good part of a pixel. Fitting the whole printed pattern
   * brings them to a few hundredths: here, within 0.06 px of where the true camera puts them
   * (we measure 0.01 to 0.04). At 1.5 m from a 160 mm code, a hundredth of a pixel at a corner
   * is about one pixel at the building, so this is the step the pose stands on.
   */
  it('locates the corners of a sharp code to a few hundredths of a pixel', async () => {
    // The sheet stands to the left of the stand, so a step to the left brings it nearer the middle of the frame.
    for (const [width, height, f, sideways] of [[1600, 1200, 1248, 0], [1600, 1200, 1248, -0.6], [2400, 1800, 1872, 0]] as const) {
      const { right } = sheetAxes(anchor);
      const eye = anchor.stand?.eye ?? [0, 0, 0];
      const camera = lookAt([eye[0] + right[0] * sideways, eye[1], eye[2] + right[2] * sideways], anchor.stand?.target ?? [0, 0, 0], f, width, height);
      const pixels = await pixelsOf((await syntheticPhoto({ project, camera })).jpeg);
      const [code] = [...findCodes(pixels)];
      if (!code) throw new Error('no code');
      const truth = trueCorners(camera);
      const refined = refineCorners({ width, height, data: luminance(pixels) }, code.corners, code.version);
      expect(refined, `${width} px, ${sideways} m aside`).toBeDefined();
      expect(worst(refined?.corners ?? code.corners, truth), `${width} px, ${sideways} m aside`).toBeLessThan(0.06);
      expect(worst(code.corners, truth)).toBeGreaterThan(0.15);
      expect(refined?.match).toBeGreaterThan(0.99);
      expect(refined?.blur).toBe(1);
    }
  }, 60_000);

  it('still locates them to 0.15 px in a soft, noisy photo, and notices the blur', async () => {
    const camera = standCamera(anchor, 1600, 1200);
    const pixels = await pixelsOf((await syntheticPhoto({ project, camera, blur: 1.5, noise: 4 })).jpeg);
    const [code] = [...findCodes(pixels)];
    if (!code) throw new Error('no code');
    const refined = refineCorners({ width: 1600, height: 1200, data: luminance(pixels) }, code.corners, code.version);
    expect(worst(refined?.corners ?? code.corners, trueCorners(camera))).toBeLessThan(0.15);
    expect(refined?.blur).toBeGreaterThan(2);
  });

  it('declines when what is under the corners is not the code', async () => {
    const camera = standCamera(anchor, 1600, 1200);
    const data = luminance(near.pixels);
    const [code] = [...findCodes(near.pixels)];
    if (!code) throw new Error('no code');
    // Corners a third of the code's width off: the finder patterns are not where they must be.
    const shifted = code.corners.map(([x, y]) => [x + 45, y - 20]) as Corners;
    expect(refineCorners({ width: 1600, height: 1200, data }, shifted, code.version)).toBeUndefined();
    // A blank patch of sky has no pattern at all.
    const sky = code.corners.map(([x, y]) => [x + 1250, y - 900]) as Corners;
    expect(refineCorners({ width: 1600, height: 1200, data }, sky, code.version)).toBeUndefined();
    // The code is at the lower left of this frame, so that patch is up in the top right.
    expect(trueCorners(camera)[0][0]).toBeLessThan(600);
    expect(trueCorners(camera)[0][1]).toBeGreaterThan(900);
  });
});
