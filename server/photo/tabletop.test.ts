import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import { jobProject } from '../../shared/place/job.js';
import { SAMPLE_JOB } from '../../shared/place/sample.js';
import type { Corners } from '../../shared/pose/pose.js';
import { readAnchorLink } from '../../shared/qr/link.js';
import { type Camera, projectPoint } from '../render/raster.js';
import { focalLength35 } from './exif.js';
import { type Pixels, findCodes, luminance } from './find.js';
import { refineCorners } from './refine.js';
import { type BoxOnTable, boxOfUnit, tableCamera, tabletopPhoto } from './tabletop.js';

const project = jobProject(SAMPLE_JOB);
const anchor = project.anchors.find((a) => a.id === 'F3');
const equipment = project.equipment;
if (!anchor || !equipment) throw new Error('the sample job has no floor sheet F3 or no equipment list');
const SIZE = { width: 1600, height: 1200 };
const view = { target: [anchor.position[0] - 2, anchor.position[2] - 1] as [number, number], onTableM: 0.6, elevationDeg: 50, azimuthDeg: 0, ...SIZE };
const camera = tableCamera(project, anchor, view);
const box: BoxOnTable = boxOfUnit(equipment, 'CH-01', 'P-1');

async function pixelsOf(jpeg: Buffer): Promise<Pixels & { channels: Uint8Array }> {
  const { data, info } = await sharp(jpeg).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, rgba: new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength), channels: data };
}

/** The four corners of the printed code (3 m square in model metres) in the picture a camera makes: top-left, top-right, bottom-right, bottom-left as printed. */
function codeCornersIn(cam: Camera): Corners {
  const h = (anchor.codeSize * anchor.scaleDown) / 2;
  const [x, y, z] = anchor.position;
  return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, b]) => projectPoint(cam, [x + a * h, y, z + b * h])) as Corners;
}

const colourAt = (p: Pixels, at: [number, number] | undefined): [number, number, number] => {
  if (!at) throw new Error('the point is not in the picture');
  const i = (Math.round(at[1]) * p.width + Math.round(at[0])) * 4;
  return [p.rgba[i] as number, p.rgba[i + 1] as number, p.rgba[i + 2] as number];
};

let sheet: Pixels;
let withBox: Pixels;
beforeAll(async () => {
  sheet = await pixelsOf((await tabletopPhoto({ project, anchor, camera })).jpeg);
  withBox = await pixelsOf((await tabletopPhoto({ project, anchor, camera, boxes: [box] })).jpeg);
}, 120_000);

describe('a table drawn by code', () => {
  it('draws a sheet whose code can be read', () => {
    const found = [...findCodes(sheet)];
    expect(found).toHaveLength(1);
    expect(readAnchorLink((found[0] as (typeof found)[number]).text)).toEqual({ projectId: 'plant-sample', anchorId: 'F3' });
  });

  it('puts the code where the camera says it is', () => {
    const [found] = [...findCodes(sheet)];
    if (!found) throw new Error('no code');
    const refined = refineCorners({ width: sheet.width, height: sheet.height, data: luminance(sheet) }, found.corners, found.version);
    expect(refined).toBeDefined();
    const truth = codeCornersIn(camera);
    for (const [i, p] of (refined?.corners ?? found.corners).entries()) {
      const t = truth[i] as [number, number];
      expect(Math.hypot(p[0] - t[0], p[1] - t[1]), `corner ${i}`).toBeLessThan(0.3);
    }
  });

  it('stands a box on the table at its real size', () => {
    const [length, width, height] = box.size;
    expect(box.size).toEqual([4.5, 1.5, 2.0]);
    const y = anchor.position[1];
    const top = colourAt(withBox, projectPoint(camera, [box.x, y + height, box.z]));
    const table = colourAt(withBox, projectPoint(camera, [box.x - length / 2 - 3, y - 0.01, box.z]));
    expect(top[0] + top[1] + top[2]).toBeGreaterThan(table[0] + table[1] + table[2]);
    // A floor point just behind the box lies under it as the camera sees it: what is there is the box, not the sheet.
    const hidden = colourAt(withBox, projectPoint(camera, [box.x, y, box.z - width / 2 - 0.5]));
    const sheetAt = colourAt(sheet, projectPoint(camera, [box.x, y, box.z - width / 2 - 0.5]));
    expect(Math.abs(sheetAt[0] - 246)).toBeLessThan(12);
    expect(Math.abs(hidden[0] - 246)).toBeGreaterThan(12);
  });

  it('can leave the sheet out or cover its code', async () => {
    for (const more of [{ noSheet: true }, { codeCovered: true }]) {
      const pixels = await pixelsOf((await tabletopPhoto({ project, anchor, camera, ...more })).jpeg);
      expect([...findCodes(pixels)], JSON.stringify(more)).toEqual([]);
    }
  }, 60_000);

  it('writes the focal length a phone would', async () => {
    const small = tableCamera(project, anchor, { ...view, width: 400, height: 300 });
    const { jpeg } = await tabletopPhoto({ project, anchor, camera: small, focalLength35: 26 });
    const { exif } = await sharp(jpeg).metadata();
    expect(focalLength35(exif)).toBe(26);
  });
});
