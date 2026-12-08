import { SHEET_AHEAD, SHEET_LEFT } from '../../shared/demo.js';
import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Mark } from '../../shared/api.js';
import { SCOPES, chooseMarks } from '../../shared/check/marks.js';
import { DEMO_DEFECTS, applyDefects, demoProject } from '../../shared/demo.js';
import type { Box } from '../../shared/findings.js';
import { rotationAngle } from '../../shared/pose/linalg.js';
import type { Anchor } from '../../shared/types.js';
import { type Camera, cameraPosition, lookAt, projectPoint, scaleCamera } from '../render/raster.js';
import { seeElements } from '../render/scene.js';
import { type SyntheticOptions, type SyntheticPhoto, sheetAxes, standCamera, syntheticPhoto } from '../render/synthetic.js';
import { jobProject } from '../../shared/place/job.js';
import { SAMPLE_JOB } from '../../shared/place/sample.js';
import { MemoryStore } from '../store.js';
import { ScriptedProvider, testConfig } from '../testing.js';
import { cropRegion } from '../verify.js';
import { CHECK_LONG_SIDE, type Prepared, checkSitePhoto, elementOutline, prepareSitePhoto } from './check.js';
import { focalPixelsFrom35 } from './exif.js';
import { tableCamera, tabletopPhoto } from './tabletop.js';

/**
 * End to end on synthetic photographs: the as-built demo site drawn by the rasteriser from a
 * camera we know, with each sheet's QR code drawn into the picture at its anchor's true place.
 * The pipeline is given only the JPEG. These are a best case (no lens distortion, a flat
 * sheet), so they prove the geometry and the plumbing, not accuracy on a real site.
 */

const project = demoProject();
const built = applyDefects(project.elements, DEMO_DEFECTS);
const byId = new Map(project.elements.map((e) => [e.id, e]));
const store = new MemoryStore();
const anchorOf = (id: string): Anchor => {
  const anchor = project.anchors.find((a) => a.id === id);
  if (!anchor) throw new Error(`no anchor ${id}`);
  return anchor;
};
const shoot = (camera: Camera, options: Partial<SyntheticOptions> = {}): Promise<SyntheticPhoto> => syntheticPhoto({ project, built, camera, ...options });
const prepare = (photo: Buffer, extra: { anchorId?: string; scope?: string; storey?: number | 'all'; horizontalFovDeg?: number } = {}) => prepareSitePhoto({ store }, { projectId: project.id, photo, ...extra });

async function prepared(photo: Buffer, extra: Parameters<typeof prepare>[1] = {}): Promise<Prepared> {
  const result = await prepare(photo, extra);
  if (!result.ok) throw new Error(`refused: ${result.reason}: ${result.message}`);
  return result.prepared;
}

/** A provider that finds every element as designed, so a check makes one look per element and no second looks. */
const agreeable = () => new ScriptedProvider({ look: (targets) => ({ findings: targets.map((t) => ({ mark: t.mark.n, status: 'as_designed', confidence: 0.9, note: 'Present.' })) }) });

/** How far the recovered camera is from the true one: metres, and degrees. */
function cameraError(found: Camera, truth: Camera): { position: number; angle: number } {
  const a = cameraPosition(found);
  const b = cameraPosition(truth);
  return { position: Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), angle: (rotationAngle(truth.r, found.r) * 180) / Math.PI };
}

/** The farthest any corner of one outline is from the nearest corner of the other, in pixels. */
function outlineGap(a: [number, number][], b: [number, number][], width: number, height: number): number {
  const reach = (from: [number, number][], to: [number, number][]) => Math.max(...from.map(([x, y]) => Math.min(...to.map(([u, v]) => Math.hypot((u - x) * width, (v - y) * height)))));
  return Math.max(reach(a, b), reach(b, a));
}

// The photographs most tests share, drawn once.
const photos = new Map<string, SyntheticPhoto>();
const STANDS = ['P1', 'P2', 'P3', 'P4'];
beforeAll(async () => {
  for (const id of STANDS) photos.set(id, await shoot(standCamera(anchorOf(id), 1600, 1200)));
}, 60_000);
const photoAt = (id: string): SyntheticPhoto => {
  const photo = photos.get(id);
  if (!photo) throw new Error(`no photo ${id}`);
  return photo;
};

describe('the camera, from the sheet in the photo', () => {
  /*
   * Tolerances, and what they mean on site. An orientation error of 0.25° swings a point
   * 15 m from the camera by 15 m × tan 0.25° = 6.5 cm; a position error moves everything by
   * its own size, so 1 cm is 1 cm. On these 1600 px synthetic photos, taken 1.5 m from a
   * 160 mm code and square in front of it, we measure 0.04° to 0.13° and 1 to 3.5 mm.
   */
  it('finds each demo sheet and recovers where the photo was taken from, to 0.25° and 1 cm', async () => {
    for (const id of STANDS) {
      const photo = photoAt(id);
      const p = await prepared(photo.jpeg);
      const error = cameraError(p.camera, photo.camera);
      expect(error.angle, `${id} orientation`).toBeLessThan(0.25);
      expect(error.position, `${id} position`).toBeLessThan(0.01);
      expect(p.pose).toMatchObject({ anchorId: id, focalSource: 'default', focalPx: 1248, cornersRefined: true });
      // The sheet is 1.5 m ahead of the stand, 0.6 m to the left and 0.3 m below the eye.
      expect(p.pose.distanceM).toBeCloseTo(Math.hypot(SHEET_AHEAD, SHEET_LEFT, 0.3), 2);
      expect(p.pose.reprojectionErrorPx).toBeLessThan(0.1);
      expect(p.pose.codeSizePx).toBeGreaterThan(100);
      expect(p.pose.codeSizePx).toBeLessThan(170);
      expect([p.meta.width, p.meta.height, p.meta.source, p.meta.anchorId]).toEqual([1600, 1200, 'upload', id]);
    }
  });

  /*
   * A phone's own 12-megapixel file has 2.5 times the pixels across the code, and the pose is
   * better for it: here 0.1° (2.6 cm at 15 m) and 5 mm; over the four sheets we measure
   * 0.02° to 0.07° and 0.5 to 2 mm. The check's pictures are still made at 1600 px.
   */
  it('does better with a 12-megapixel photo, reads its focal length from EXIF, and makes 1600 px pictures', async () => {
    const f = focalPixelsFrom35(26, 4000, 3000);
    const photo = await shoot(standCamera(anchorOf('P2'), 4000, 3000, f), { supersample: 1, noise: 2, focalLength35: 26 });
    const p = await prepared(photo.jpeg);
    const truth = scaleCamera(photo.camera, CHECK_LONG_SIDE / 4000);
    const error = cameraError(p.camera, truth);
    expect(error.angle).toBeLessThan(0.1);
    expect(error.position).toBeLessThan(0.005);
    expect(p.pose.focalSource).toBe('exif');
    expect(p.pose.focalPx).toBeCloseTo(f * 0.4, 0);
    expect(p.pose.codeSizePx).toBeGreaterThan(300);
    for (const picture of [p.pictures.photo, p.pictures.design]) {
      const meta = await sharp(picture.jpeg).metadata();
      expect([meta.format, meta.width, meta.height, picture.width, picture.height]).toEqual(['jpeg', 1600, 1200, 1600, 1200]);
      // Nothing of the phone's metadata is kept in what is stored and sent to the model.
      expect(meta.exif).toBeUndefined();
    }
    // More pixels on the code, less expected error at the building.
    expect(p.pose.outlineErrorCm).toBeLessThan((await prepared(photoAt('P2').jpeg)).pose.outlineErrorCm / 2);
  }, 30_000);

  it('uses a field of view the caller states, and says so', async () => {
    // A wider lens than the default, seen from a step towards the sheet's side of the stand.
    const anchor = anchorOf('P1');
    const { right } = sheetAxes(anchor);
    const eye = anchor.stand?.eye ?? [0, 0, 0];
    const camera = lookAt([eye[0] - right[0] * 0.6, eye[1], eye[2] - right[2] * 0.6], anchor.stand?.target ?? [0, 0, 0], 1000, 1600, 1200);
    const photo = await shoot(camera);
    const horizontalFovDeg = (2 * Math.atan(800 / 1000) * 180) / Math.PI;
    const told = await prepared(photo.jpeg, { horizontalFovDeg });
    expect(told.pose).toMatchObject({ focalSource: 'caller', focalPx: 1000 });
    const error = cameraError(told.camera, camera);
    expect(error.angle).toBeLessThan(0.25);
    expect(error.position).toBeLessThan(0.01);
    expect(told.pose.note).toMatch(/field of view sent with the photo/);

    // Not told, the pipeline assumes a phone's main camera, 25% too long here. Nothing in one
    // photo of a flat code gives that away: the answer comes back, placed 25% too far from the
    // sheet, and all the result can do is say the focal length was assumed.
    const assumed = await prepare(photo.jpeg);
    if (assumed.ok) {
      expect(assumed.prepared.pose.focalSource).toBe('default');
      expect(assumed.prepared.pose.distanceM / told.pose.distanceM).toBeGreaterThan(1.15);
      expect(assumed.prepared.pose.note).toMatch(/focal length was assumed/);
    } else {
      expect(assumed.reason).toBe('pose_unreliable');
    }
  });

  it('turns a photo the way its EXIF says it was held, and refuses one that is on its side', async () => {
    const upright = photoAt('P1').jpeg;
    // Stored a quarter turn anticlockwise, with the tag that says "turn me clockwise to view".
    const tagged = await sharp(upright).rotate(270).withMetadata({ orientation: 6 }).jpeg({ quality: 92 }).toBuffer();
    expect((await sharp(tagged).metadata()).width).toBe(1200);
    const p = await prepared(tagged);
    expect([p.meta.width, p.meta.height]).toEqual([1600, 1200]);
    expect(cameraError(p.camera, photoAt('P1').camera).angle).toBeLessThan(0.3);

    const sideways = await prepare(await sharp(upright).rotate(90).jpeg({ quality: 92 }).toBuffer());
    expect(sideways).toMatchObject({ ok: false, reason: 'pose_unreliable', detail: 'tilted' });
    expect(sideways.ok ? '' : sideways.message).toMatch(/turned 90° from upright/);
  });

  it('searches a photo of more than 12.5 megapixels at a reduced size, the right way up', async () => {
    // A 14.5-megapixel photo held upright in the hand and stored on its side, as phones do.
    // An upright frame is narrow, so the person has stepped across to bring the sheet well into it.
    const p3 = anchorOf('P3');
    const aside = sheetAxes(p3).right;
    const from = p3.stand?.eye ?? [0, 0, 0];
    const camera = lookAt([from[0] - aside[0] * 0.5, from[1], from[2] - aside[2] * 0.5], p3.stand?.target ?? [0, 0, 0], 0.78 * 4400, 3300, 4400);
    const photo = await shoot(camera, { supersample: 1 });
    const stored = await sharp(photo.jpeg).rotate(270).withMetadata({ orientation: 6 }).jpeg({ quality: 92 }).toBuffer();
    const meta = await sharp(stored).metadata();
    expect([meta.width, meta.height]).toEqual([4400, 3300]);
    const p = await prepared(stored);
    expect([p.meta.width, p.meta.height]).toEqual([1200, 1600]);
    // The code was looked for at 12.5 megapixels: 0.93 of its size in the file.
    const anchor = anchorOf('P3');
    const { right } = sheetAxes(anchor);
    const edge = [-1, 1].map((side) => projectPoint(camera, [anchor.position[0] + side * 0.08 * right[0], anchor.position[1], anchor.position[2] + side * 0.08 * right[2]]) as [number, number]);
    const inFile = Math.hypot((edge[1] as [number, number])[0] - (edge[0] as [number, number])[0], (edge[1] as [number, number])[1] - (edge[0] as [number, number])[1]);
    // The sheet is seen at an angle here, so its width across the frame is a little under its true side.
    expect(p.pose.codeSizePx / inFile).toBeGreaterThan(0.9);
    expect(p.pose.codeSizePx / inFile).toBeLessThan(1.0);
    const error = cameraError(p.camera, scaleCamera(camera, 1600 / 4400));
    expect(error.angle).toBeLessThan(0.15);
    expect(error.position).toBeLessThan(0.005);
  }, 60_000);
});

describe('the elements chosen and their outlines', () => {
  /*
   * "A few pixels": 5 px in a 1600 px frame. At the demo building, 20 m from the camera, a
   * pixel is 1.6 cm, so 5 px is 8 cm. We measure up to 3 px from P1 and 1 px from P4.
   */
  it('match what a render from the true camera gives, to 5 px', async () => {
    for (const id of ['P1', 'P4']) {
      const photo = photoAt(id);
      const p = await prepared(photo.jpeg);
      const truth = chooseMarks(project.elements, seeElements(project.elements, photo.camera), SCOPES[0]!);
      const want = new Map(truth.marks.map((m) => [m.element.id, m]));
      const got = new Map(p.meta.marks.map((m) => [m.elementId, m]));
      // Elements mostly hidden behind others from here are not judged, so fewer than are in view.
      expect(got.size).toBeGreaterThan(55);
      // An element right at the size limit may fall either side of it; nothing else may differ.
      const onlyOne = [...got.keys()].filter((e) => !want.has(e)).length + [...want.keys()].filter((e) => !got.has(e)).length;
      expect(onlyOne, `${id}: elements chosen by one and not the other`).toBeLessThanOrEqual(2);
      let compared = 0;
      for (const [elementId, mark] of got) {
        const element = byId.get(elementId);
        const other = want.get(elementId);
        if (!element || !other) continue;
        const outline = elementOutline(element, photo.camera);
        if (!outline) continue;
        expect(outlineGap(mark.hull, outline, 1600, 1200), `${id} ${elementId} outline`).toBeLessThan(5);
        // The visible part's box comes from the ID pass, a pixel at a time.
        mark.box.forEach((v, i) => expect(Math.abs(v - (other.box[i] as number)) * (i % 2 ? 1200 : 1600), `${id} ${elementId} box`).toBeLessThan(6));
        compared++;
      }
      expect(compared).toBeGreaterThan(55);
      expect(p.meta.marks.map((m) => m.n)).toEqual(p.meta.marks.map((_, i) => i + 1));
    }
  });

  it('tells the drawing code how far each element is and where the camera stood', async () => {
    const photo = photoAt('P1');
    const p = await prepared(photo.jpeg);
    const eye = cameraPosition(p.camera);
    for (const mark of p.meta.marks) {
      const c = byId.get(mark.elementId)?.center as [number, number, number];
      expect(mark.depth, `${mark.elementId} depth`).toBeDefined();
      expect(Math.abs((mark.depth as number) - Math.hypot(c[0] - eye[0], c[1] - eye[1], c[2] - eye[2])), `${mark.elementId} depth`).toBeLessThan(0.01);
    }
    const view = p.meta.view;
    if (!view) throw new Error('the photo of P1 gave no view');
    const truth = cameraPosition(photo.camera);
    expect(Math.abs(view.eye[0] - truth[0])).toBeLessThan(0.02);
    expect(Math.abs(view.eye[1] - truth[2])).toBeLessThan(0.02);
    expect(Math.hypot(view.towards[0], view.towards[1])).toBeCloseTo(1, 4);
    const ahead = Math.hypot(photo.camera.r[6], photo.camera.r[8]);
    const cos = (view.towards[0] * photo.camera.r[6] + view.towards[1] * photo.camera.r[8]) / ahead;
    expect((Math.acos(Math.min(1, cos)) * 180) / Math.PI).toBeLessThan(0.5);
    expect(Math.abs(view.focalPx - p.pose.focalPx)).toBeLessThan(0.1);
    expect(view.outlineErrorCm).toBe(p.pose.outlineErrorCm);
    expect(view.codeDistanceM).toBe(p.pose.distanceM);
    expect(view.atM).toBeGreaterThan(0);
  });

  it('keeps to the scope and storey asked for', async () => {
    const p = await prepared(photoAt('P1').jpeg, { scope: 'safety', storey: 1 });
    const kinds = new Set(p.meta.marks.map((m) => byId.get(m.elementId)?.kind));
    expect([...kinds].sort()).toEqual(['guardrail', 'slab']);
    expect(p.meta.marks.every((m) => byId.get(m.elementId)?.storey === 1)).toBe(true);
  });
});

/** One element's strip, cut into its three tiles, with where its outline falls in a tile. */
const TILE = 384;
const GAP = 8;
interface Strip {
  /** Pixel of tile 0 (the site), 1 (the design, outlined) or 2 (the site, outlined). */
  at(tile: number, x: number, y: number): [number, number, number];
  /** The outline in tile pixels, from the mark's hull and the region the strip shows. */
  outline: [number, number][];
}

async function readStrip(strip: Buffer, mark: Mark, width: number, height: number): Promise<Strip> {
  const { data, info } = await sharp(strip).raw().toBuffer({ resolveWithObject: true });
  expect([info.width, info.height]).toEqual([TILE * 3 + GAP * 2, TILE]);
  // The patch of the frame a first look shows, fitted whole into a square tile (`server/images.ts`).
  const region: Box = cropRegion(mark.box, 'close');
  const left = Math.max(0, Math.floor(region[0] * width));
  const top = Math.max(0, Math.floor(region[1] * height));
  const w = Math.max(8, Math.min(width - left, Math.ceil((region[2] - region[0]) * width)));
  const h = Math.max(8, Math.min(height - top, Math.ceil((region[3] - region[1]) * height)));
  const scale = Math.min(TILE / w, TILE / h);
  const ox = Math.floor((TILE - Math.max(1, Math.round(w * scale))) / 2);
  const oy = Math.floor((TILE - Math.max(1, Math.round(h * scale))) / 2);
  return {
    at: (tile, x, y) => {
      const i = (y * info.width + tile * (TILE + GAP) + x) * info.channels;
      return [data[i] as number, data[i + 1] as number, data[i + 2] as number];
    },
    outline: mark.hull.map(([x, y]) => [(x * width - left) * scale + ox, (y * height - top) * scale + oy]),
  };
}

/** Distance from a point to the nearest edge of a polygon, and whether the point is inside it. */
function toPolygon(polygon: [number, number][], x: number, y: number): { distance: number; inside: boolean } {
  let distance = Number.POSITIVE_INFINITY;
  let inside = false;
  for (let i = 0; i < polygon.length; i++) {
    const [ax, ay] = polygon[i] as [number, number];
    const [bx, by] = polygon[(i + 1) % polygon.length] as [number, number];
    const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)));
    distance = Math.min(distance, Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)));
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return { distance, inside };
}

/** The outline's own ink: the magenta of `server/images.ts`, told apart from the design's purples and reds. */
const isOutline = ([r, g, b]: [number, number, number]) => r > 170 && g < 90 && b > 90 && b < 190;
const brightness = ([r, g, b]: [number, number, number]) => 0.299 * r + 0.587 * g + 0.114 * b;

/** The site tile against the design tile, over the pixels well inside the outline. */
function compare(strip: Strip): { pixels: number; difference: number; correlation: number } {
  let n = 0;
  let difference = 0;
  let sa = 0;
  let sb = 0;
  let saa = 0;
  let sbb = 0;
  let sab = 0;
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const where = toPolygon(strip.outline, x + 0.5, y + 0.5);
      // Keep clear of the outline's own stroke, which is drawn on the design tile only.
      if (!where.inside || where.distance < 5) continue;
      const site = strip.at(0, x, y);
      const design = strip.at(1, x, y);
      difference += (Math.abs(site[0] - design[0]) + Math.abs(site[1] - design[1]) + Math.abs(site[2] - design[2])) / 3;
      const a = brightness(site);
      const b = brightness(design);
      n++;
      sa += a;
      sb += b;
      saa += a * a;
      sbb += b * b;
      sab += a * b;
    }
  }
  const va = saa - (sa * sa) / n;
  const vb = sbb - (sb * sb) / n;
  return { pixels: n, difference: difference / n, correlation: va > n && vb > n ? (sab - (sa * sb) / n) / Math.sqrt(va * vb) : 0 };
}

describe('a whole check from one photo', () => {
  it('returns a run made of one strip per element, each with its outline over the element', async () => {
    // The as-built site drawn in the design's own colours and light, so that "the same patch,
    // the same place" can be asserted pixel for pixel: where the site was built to the design,
    // the two tiles agree; where an element is missing, they do not.
    const photo = await shoot(standCamera(anchorOf('P1'), 1600, 1200), { look: 'design' });
    const provider = agreeable();
    const result = await checkSitePhoto({ provider, config: testConfig(), store }, { projectId: project.id, photo: photo.jpeg });
    if (!result.ok) throw new Error(result.message);
    const { run, pose, pictures } = result;

    expect(run).toMatchObject({ projectId: project.id, anchorId: 'P1', source: 'upload', mode: 'live', width: 1600, height: 1200 });
    expect(run.findings).toHaveLength(run.marks.length);
    expect(run.findings.every((f) => f.status === 'as_designed')).toBe(true);
    expect(run.hashes).toEqual({ photo: pictures.photo.sha256, design: pictures.design.sha256 });
    expect([pictures.photo.width, pictures.photo.height, pictures.design.width, pictures.design.height]).toEqual([1600, 1200, 1600, 1200]);
    // The caveat about the pose is in the result twice: as numbers, and in the run's own notes.
    expect(pose.outlineErrorCm).toBeGreaterThan(5);
    expect(pose.outlineErrorCm).toBeLessThan(30);
    expect(pose.note).toMatch(/approximate: expect outlines about \d+ cm off at \d+ m/);
    expect(run.warnings).toContain(pose.note);

    // One strip per element, in the order the looks were made.
    const order = provider.looks.flat();
    expect(order).toHaveLength(run.marks.length);
    expect(provider.strips).toHaveLength(run.marks.length);
    const stripOf = async (elementId: string) => {
      const mark = run.marks.find((m) => m.elementId === elementId);
      if (!mark) throw new Error(`${elementId} was not judged`);
      return { mark, strip: await readStrip(provider.strips[order.indexOf(mark.n)] as Buffer, mark, 1600, 1200) };
    };

    const planted = new Map(DEMO_DEFECTS.map((d) => [d.elementId, d.kind]));
    // Two elements that were never built, and four sound ones that nothing else is in front of.
    const missing = ['SLB-S1-B2', 'COL-S2-B3'];
    const sound = ['COL-S0-C4', 'COL-S1-C4', 'SLB-S1-B1', 'WAL-S0-A4-B4'];
    missing.forEach((id) => expect(planted.get(id)).toBe('missing'));
    sound.forEach((id) => expect(planted.has(id)).toBe(false));

    for (const elementId of [...missing, ...sound]) {
      const { mark, strip } = await stripOf(elementId);
      // The outline is drawn on the middle and right tiles, along the mark's hull, and not on the left.
      const ink: [number, number][][] = [[], [], []];
      for (let tile = 0; tile < 3; tile++) for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) if (isOutline(strip.at(tile, x, y))) (ink[tile] as [number, number][]).push([x, y]);
      expect((ink[1] as unknown[]).length, `${elementId} outline on the design tile`).toBeGreaterThan(60);
      expect((ink[2] as unknown[]).length, `${elementId} outline on the site tile`).toBeGreaterThan(60);
      const onLine = (ink[1] as [number, number][]).filter(([x, y]) => toPolygon(strip.outline, x + 0.5, y + 0.5).distance < 4).length;
      expect(onLine / (ink[1] as unknown[]).length, `${elementId} outline follows the hull`).toBeGreaterThan(0.95);
      // And the hull is where the element truly is: within 5 px of its outline from the true camera.
      const truth = elementOutline(byId.get(elementId)!, photo.camera);
      expect(outlineGap(mark.hull, truth ?? [], 1600, 1200), `${elementId} outline in the right place`).toBeLessThan(5);

      const seen = compare(strip);
      expect(seen.pixels, `${elementId} pixels inside the outline`).toBeGreaterThan(500);
      if (missing.includes(elementId)) {
        // Inside the outline the design shows the element and the site shows what is behind it.
        expect(seen.difference, `${elementId} site differs from design`).toBeGreaterThan(30);
      } else {
        expect(seen.difference, `${elementId} site matches design`).toBeLessThan(14);
        expect(seen.correlation, `${elementId} same structure`).toBeGreaterThan(0.6);
      }
    }
    // The left tile is the bare site: no outline ink anywhere on it, for any element.
    for (const elementId of sound) {
      const { strip } = await stripOf(elementId);
      let stray = 0;
      for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) if (isOutline(strip.at(0, x, y))) stray++;
      expect(stray, `${elementId} bare site tile`).toBe(0);
    }
  }, 60_000);

  it('shows the same structure for standing elements when the site is concrete and sky', async () => {
    // Painted as a site, colours no longer match the design's, but brightness inside the outline
    // still follows it where the element stands (two lit faces against what is behind), and
    // does not where the element was never built. From the terrace, looking down on the slab.
    const provider = agreeable();
    const result = await checkSitePhoto({ provider, config: testConfig(), store }, { projectId: project.id, photo: photoAt('P4').jpeg });
    if (!result.ok) throw new Error(result.message);
    const order = provider.looks.flat();
    const correlation = async (elementId: string) => {
      const mark = result.run.marks.find((m) => m.elementId === elementId);
      if (!mark) throw new Error(`${elementId} was not judged`);
      return compare(await readStrip(provider.strips[order.indexOf(mark.n)] as Buffer, mark, 1600, 1200)).correlation;
    };
    for (const id of ['COL-S0-C4', 'COL-S1-C4', 'SLB-S0-B2']) expect(await correlation(id), `${id} stands`).toBeGreaterThan(0.7);
    for (const id of ['COL-S2-B3', 'SLB-S1-B2']) expect(await correlation(id), `${id} is missing`).toBeLessThan(0.45);
  }, 60_000);
});

describe('photos that cannot be checked', () => {
  const p1 = anchorOf('P1');
  const stand = standCamera(p1, 1600, 1200);
  const withSheet = (link: string) => shoot(stand, { sheets: [{ anchor: p1, link }] });

  it('says when there is no sheet in the photo', async () => {
    const photo = await shoot(stand, { sheets: [] });
    const result = await prepare(photo.jpeg);
    expect(result).toMatchObject({ ok: false, reason: 'no_code' });
    expect(result.ok ? '' : result.message).toMatch(/No QR sheet was found/);
  });

  it('says when the code is another project’s, another sheet, or not a sheet at all', async () => {
    const cases: [string, string | undefined, string, RegExp][] = [
      ['https://pramaan.test/a/another-site/P1', undefined, 'other_project', /belongs to another project/],
      ['https://example.org/menu', undefined, 'not_a_sheet', /not one of this app’s sheets/],
      [`https://pramaan.test/a/${project.id}/P9`, undefined, 'unknown_anchor', /\(P9\) is not one of this project’s sheets/],
      [`https://pramaan.test/a/${project.id}/D1`, undefined, 'desk_sheet', /desk sheet/],
      [`https://pramaan.test/a/${project.id}/P1`, 'P2', 'other_anchor', /shows sheet P1, but the check was asked for sheet P2/],
    ];
    for (const [link, anchorId, reason, message] of cases) {
      const result = await prepare((await withSheet(link)).jpeg, { anchorId });
      expect(result, link).toMatchObject({ ok: false, reason });
      expect(result.ok ? '' : result.message).toMatch(message);
    }
    // The same sheet, asked for by name, is accepted; so is a sheet printed for another address.
    expect((await prepare(photoAt('P1').jpeg, { anchorId: 'P1' })).ok).toBe(true);
    expect((await prepare((await withSheet(`http://192.168.1.20:8080/a/${project.id}/P1/`)).jpeg)).ok).toBe(true);
  }, 30_000);

  it('refuses the pose when the code is too small in the frame, with what to do about it', async () => {
    // The same view from farther back along the line from the sheet: the code shrinks.
    const eye = p1.stand?.eye ?? [0, 0, 0];
    const { out } = sheetAxes(p1);
    const from = (back: number) => lookAt([eye[0] + out[0] * back, eye[1], eye[2] + out[2] * back], p1.stand?.target ?? [0, 0, 0], 1248, 1600, 1200);
    // About 3 m from the sheet it is some 65 px across: read, but good for nothing better than a metre at the building.
    const three = await prepare((await shoot(from(1.6))).jpeg);
    expect(three).toMatchObject({ ok: false, reason: 'pose_unreliable', detail: 'too_uncertain' });
    expect(three.ok ? '' : three.message).toMatch(/outlines would be about \d+ cm off at the building.*Stand closer to the sheet/);
    // 4 m away it is 51 px across, under two pixels a module.
    const four = await prepare((await shoot(from(2.5))).jpeg);
    expect(four).toMatchObject({ ok: false, reason: 'pose_unreliable', detail: 'code_too_small' });
    expect(four.ok ? '' : four.message).toMatch(/code is only \d+ px across.*Stand closer/);
  });

  it('refuses a photo too blurred to read the code, and still fixes the camera in a soft one', async () => {
    const soft = await prepared((await shoot(stand, { blur: 1.5, noise: 3 })).jpeg);
    expect(cameraError(soft.camera, stand).angle).toBeLessThan(0.3);
    const blurred = await prepare((await shoot(stand, { blur: 4 })).jpeg);
    expect(blurred).toMatchObject({ ok: false, reason: 'no_code' });
  });

  it('says when the sheet is found but none of the building is in view', async () => {
    // Standing over the sheet and looking down at it: the building is above the frame.
    const { out } = sheetAxes(p1);
    const down = lookAt([p1.position[0] + out[0] * 0.6, p1.position[1] + 0.9, p1.position[2] + out[2] * 0.6], p1.position, 1248, 1600, 1200);
    const result = await prepare((await shoot(down)).jpeg);
    expect(result).toMatchObject({ ok: false, reason: 'nothing_in_view' });
    expect(result.ok ? '' : result.message).toMatch(/Sheet P1 was found, but none of the building is in the photo/);
    // The building in view, but nothing of the storey asked for.
    const storey = await prepare(photoAt('P1').jpeg, { storey: 3 });
    expect(storey).toMatchObject({ ok: false, reason: 'nothing_in_view' });
    expect(storey.ok ? '' : storey.message).toMatch(/nothing this check covers/);
  });

  it('refuses what is not a usable picture or a known project, in plain words', async () => {
    const tiny = await sharp({ create: { width: 120, height: 90, channels: 3, background: '#808080' } }).jpeg().toBuffer();
    const cases: [Buffer, string, RegExp][] = [
      [Buffer.alloc(0), 'bad_photo', /empty/],
      [Buffer.from('this is not a picture'), 'bad_photo', /not a picture we can read/],
      [tiny, 'bad_photo', /too small/],
      [await sharp({ create: { width: 320, height: 240, channels: 3, background: '#808080' } }).gif().toBuffer(), 'bad_photo', /JPEG, PNG or WebP/],
    ];
    for (const [photo, reason, message] of cases) {
      const result = await prepare(photo);
      expect(result).toMatchObject({ ok: false, reason });
      expect(result.ok ? '' : result.message).toMatch(message);
    }
    expect(await prepareSitePhoto({ store }, { projectId: 'nope', photo: photoAt('P1').jpeg })).toMatchObject({ ok: false, reason: 'no_project' });
    expect(await prepare(photoAt('P1').jpeg, { scope: 'everything' })).toMatchObject({ ok: false, reason: 'bad_request' });
    expect(await prepare(photoAt('P1').jpeg, { storey: 1.5 })).toMatchObject({ ok: false, reason: 'bad_request' });
    expect(await prepare(photoAt('P1').jpeg, { horizontalFovDeg: 400 })).toMatchObject({ ok: false, reason: 'bad_request' });
  });

  it('asks the model nothing when the photo is refused', async () => {
    const provider = agreeable();
    const result = await checkSitePhoto({ provider, config: testConfig(), store }, { projectId: project.id, photo: (await shoot(stand, { sheets: [] })).jpeg });
    expect(result.ok).toBe(false);
    expect(provider.looks).toHaveLength(0);
  });

  it('does not run the structure check on a floor sheet', async () => {
    // A table holds no building to compare: the floor sheet is turned away, with its own reason.
    const job = jobProject(SAMPLE_JOB);
    const f3 = job.anchors.find((a) => a.id === 'F3') as Anchor;
    const camera = tableCamera(job, f3, { target: [f3.position[0] - 2, f3.position[2] - 1], onTableM: 0.6, elevationDeg: 50, azimuthDeg: 0, width: 1600, height: 1200 });
    const photo = (await tabletopPhoto({ project: job, anchor: f3, camera })).jpeg;
    const result = await prepareSitePhoto({ store }, { projectId: 'plant-sample', photo });
    expect(result).toMatchObject({ ok: false, reason: 'floor_sheet' });
    expect(result.ok ? '' : result.message).toMatch(/Sheet F3 is a floor sheet/);
  }, 30_000);
});
