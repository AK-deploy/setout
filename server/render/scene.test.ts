import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { MIN_AREA, SCOPES, chooseMarks } from '../../shared/check/marks.js';
import { DEMO_DEFECTS, applyDefects, demoProject } from '../../shared/demo.js';
import { KIND_COLOUR } from '../../shared/scene/palette.js';
import type { BuildingElement } from '../../shared/types.js';
import { findCodes } from '../photo/find.js';
import { rgbToPicture } from './picture.js';
import { lookAt, projectPoint } from './raster.js';
import { DESIGN_GROUND, DESIGN_LIGHT, PAPER, drawDesign, hexRgb, lit, partBox, seeElements } from './scene.js';
import { SYNTHETIC_ORIGIN, standCamera, syntheticPhoto } from './synthetic.js';

const project = demoProject();
const column = (id: string, x: number, z: number): BuildingElement => ({ id, kind: 'column', label: id, storey: 0, grid: 'A1', center: [x, 1.5, z], size: [0.3, 3, 0.45], props: {} });

describe('the ID pass', () => {
  it('numbers elements by their place in the list and reports where each is seen', () => {
    const elements = [column('near', 0, 0), column('hidden', 0, -6), column('behind', 0, 30), column('side', 3, 0)];
    const camera = lookAt([0, 1.5, 10], [0, 1.5, 0], 400, 640, 480);
    const seen = seeElements(elements, camera);
    // The second column stands straight behind the first; the third is behind the camera.
    expect([...seen.keys()].sort()).toEqual([1, 4]);
    const near = seen.get(1);
    // A 0.3 × 3 m face 9.775 m away: 0.3 × 400 / 9.775 pixels wide and ten times as tall.
    const wide = (0.3 * 400) / 9.775;
    expect(near?.pixels).toBeGreaterThan(wide * wide * 10 * 0.9);
    expect(near?.pixels).toBeLessThan(wide * wide * 10 * 1.1);
    expect(near?.area).toBeCloseTo((near?.pixels ?? 0) / (640 * 480), 9);
    const corners = [-0.15, 0.15].flatMap((dx) => [0, 3].map((y) => projectPoint(camera, [dx, y, 0.225]) as [number, number]));
    const box = near?.box ?? [0, 0, 0, 0];
    expect(Math.abs(box[0] * 640 - Math.min(...corners.map((c) => c[0])))).toBeLessThanOrEqual(1);
    expect(Math.abs(box[2] * 640 - Math.max(...corners.map((c) => c[0])))).toBeLessThanOrEqual(1);
    expect(Math.abs(box[1] * 480 - Math.min(...corners.map((c) => c[1])))).toBeLessThanOrEqual(1);
    expect(Math.abs(box[3] * 480 - Math.max(...corners.map((c) => c[1])))).toBeLessThanOrEqual(1);
    // The point given for it is on it: at the middle of the frame.
    expect(near?.at[0]).toBeCloseTo(0.5, 1);
    expect(seen.get(4)?.at[0]).toBeGreaterThan(0.6);
  });

  it('sees the demo block from its first standing position, front before back', () => {
    const anchor = project.anchors[0];
    if (!anchor) throw new Error('no anchor');
    const camera = standCamera(anchor, 800, 600);
    const seen = seeElements(project.elements, camera);
    const visible = new Set(project.elements.filter((_, i) => (seen.get(i + 1)?.area ?? 0) >= MIN_AREA).map((e) => e.id));
    // The corner column nearest the camera, the front wall and the scaffold are in plain view.
    for (const id of ['COL-S0-C1', 'COL-S2-C1', 'WAL-S0-C1-C2', 'SCF-B1-C1', 'GRD-S1-C1-C2']) expect(visible.has(id), id).toBe(true);
    // The rear wall panels are behind the front ones, and a ground-floor slab does not exist.
    expect(visible.has('WAL-S0-A3-A4')).toBe(false);
    const { marks } = chooseMarks(project.elements, seen, SCOPES[0]!);
    expect(marks.length).toBeGreaterThan(60);
    expect(marks.map((m) => m.n)).toEqual(marks.map((_, i) => i + 1));
  });

  it('draws a rod as a thin square bar along its length', () => {
    const { centre, half } = partBox({ shape: 'rod', from: [1, 0, 2], to: [4, 4, 2], radius: 0.03, role: 'timber' });
    expect(centre).toEqual([2.5, 2, 2]);
    const [along, a, b] = half;
    expect(Math.hypot(...along)).toBeCloseTo(2.5, 9);
    expect(Math.hypot(...a)).toBeCloseTo(0.03, 9);
    expect(Math.hypot(...b)).toBeCloseTo(0.03, 9);
    const dot = (p: number[], q: number[]) => p.reduce((s, v, i) => s + v * (q[i] ?? 0), 0);
    expect(dot(along, a)).toBeCloseTo(0, 9);
    expect(dot(along, b)).toBeCloseTo(0, 9);
    expect(dot(a, b)).toBeCloseTo(0, 9);
  });
});

describe('the design picture', () => {
  it('draws each kind in its colour on paper, lit so that faces differ', async () => {
    const elements = [column('only', 0, 0)];
    const camera = lookAt([4, 2.5, 7], [0, 1.5, 0], 500, 320, 240);
    const rgb = drawDesign(elements, camera);
    expect(rgb).toHaveLength(320 * 240 * 3);
    const px = (x: number, y: number) => [...rgb.subarray((y * 320 + x) * 3, (y * 320 + x) * 3 + 3)];
    expect(px(5, 5)).toEqual(PAPER);
    expect(px(5, 235)).toEqual(DESIGN_GROUND);
    const base = hexRgb(KIND_COLOUR.column);
    const front = lit(base, [0, 0, 1], DESIGN_LIGHT);
    const side = lit(base, [1, 0, 0], DESIGN_LIGHT);
    // The sun is in front and to the left: the front face is brighter than the right-hand one.
    expect(front[2]).toBeGreaterThan(side[2] + 20);
    const colours = new Set<string>();
    for (let y = 0; y < 240; y++) for (let x = 0; x < 320; x++) colours.add(px(x, y).join(','));
    expect(colours.has(front.join(','))).toBe(true);
    expect(colours.has(side.join(','))).toBe(true);
    const picture = await rgbToPicture(rgb, 320, 240);
    const meta = await sharp(picture.jpeg).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(['jpeg', 320, 240]);
    expect(picture.sha256).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('synthetic photographs', () => {
  it('shows the sheet’s code where the anchor is, readable and the right way up', async () => {
    const anchor = project.anchors[0];
    if (!anchor) throw new Error('no anchor');
    const camera = standCamera(anchor, 1280, 960);
    const photo = await syntheticPhoto({ project, built: applyDefects(project.elements, DEMO_DEFECTS), camera });
    const { data, info } = await sharp(photo.jpeg).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    expect([info.width, info.height]).toEqual([1280, 960]);
    const [code] = [...findCodes({ width: info.width, height: info.height, rgba: new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength) })];
    if (!code) throw new Error('no code in the photo');
    expect(code.text).toBe(`${SYNTHETIC_ORIGIN}/a/${project.id}/${anchor.id}`);
    // The code's centre is the anchor's position, seen through the true camera.
    const centre = projectPoint(camera, anchor.position) as [number, number];
    const [topLeft, topRight, bottomRight, bottomLeft] = code.corners;
    // The decoder's own corners are only good to a pixel or so.
    expect(Math.abs((topLeft[0] + bottomRight[0]) / 2 - centre[0])).toBeLessThan(2);
    expect(Math.abs((topLeft[1] + bottomRight[1]) / 2 - centre[1])).toBeLessThan(2);
    expect(topLeft[1]).toBeLessThan(bottomLeft[1]);
    expect(topLeft[0]).toBeLessThan(topRight[0]);
  });
});
