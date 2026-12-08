import { padsOnLevel } from '../../shared/equipment.js';
import { jobProject } from '../../shared/place/job.js';
import { SAMPLE_JOB } from '../../shared/place/sample.js';
import { floorSheetPrint } from '../../shared/place/sheet.js';
import type { V3 } from '../../shared/pose/linalg.js';
import { focalPixelsFrom35 } from '../../server/photo/exif.js';
import { tableCamera } from '../../server/photo/tabletop.js';
import { type Camera, cameraPosition, projectPoint } from '../../server/render/raster.js';

/**
 * The room of the rendered placement cases (S2) as the generator sees it, a repeatable random
 * source, the camera of a case and the rule that the printed code is in view. Nothing here
 * uses the product's place code, its code finder or its pose solver: a case is kept or redrawn
 * by this file's geometry alone.
 *
 * Every constant below is chosen for the set. None of them is a measurement.
 */

/** Chosen for the set: the number of rendered placement cases. */
export const S2_TOTAL = 200;
/** Chosen for the set: the size of every picture, pixels. */
export const S2_SIZE = { width: 1600, height: 1200 } as const;
/** Chosen for the set: the 35 mm equivalent focal length of every picture, millimetres. */
export const S2_FOCAL35 = 26;
/** Chosen for the set: a box set on a pad by hand is not centred to the millimetre, 0.15 m on the floor is 3 mm on the table. */
export const ON_PAD_JITTER_M = 0.15;
/** Chosen for the set: the centre of an off-pad box is at least this far outside every pad, metres. */
export const OFF_PAD_CLEAR_M = 0.8;
/** Chosen for the set: how far across a line the centre of a box on a line may lie, metres. */
export const LINE_OFFSET_M = 0.05;
/** Chosen for the set: the least distance between a box and the edge of the floor, metres. */
export const FLOOR_EDGE_M = 0.1;
/** Chosen for the set: how much longer or wider than a pad a box may be and still count as fitting it, metres. */
export const PAD_FIT_SLACK_M = 0.2;
/** Chosen for the set: where the camera may stand. Distance on the real table, metres; elevation and roll, degrees. */
export const VIEW_RANGE = { onTableM: [0.45, 0.6], elevationDeg: [35, 65], rollDeg: [-5, 5] } as const;
/** Chosen for the set: the share of the picture's width and height kept clear round the code. */
export const FRAME_BORDER = 0.03;
/** Chosen for the set: how many draws are made before a position or a view is given up. */
export const TRIES = 500;

/** A repeatable random source (mulberry32): numbers from 0 up to but not 1. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The source of case `n` of a set: one case does not depend on the cases before it. */
export const caseRandom = (seed: number, n: number): (() => number) => seeded((Math.imul(seed, 1000003) + n) >>> 0);

/** The sample job, built once. */
export const project = jobProject(SAMPLE_JOB);
const floorAnchor = project.anchors.find((a) => a.floor !== undefined);
if (floorAnchor?.floor === undefined) throw new Error('The sample job has no floor sheet.');
export const anchor = floorAnchor;
export const level: number = floorAnchor.floor.level;
const levelY = project.levels[level];
if (levelY === undefined) throw new Error(`The sample job has no level ${level}.`);
/** Height of the floor the sheet lies for, metres. */
export const floorY: number = levelY;
export const pads = padsOnLevel(project.equipment ?? { rooms: [], pads: [], units: [] }, level);
/** The seven boxes of the table. A box's unit is its tag, or none when it has none. */
export const boxes = SAMPLE_JOB.tableBoxes ?? [];
/** The two extents of the floor, metres: along X and along Z. */
export const floor = { x: project.gridX[project.gridX.length - 1] ?? 0, z: project.gridZ[project.gridZ.length - 1] ?? 0 } as const;
export const print = floorSheetPrint(project, anchor);

/** A box set on the table: real size (length, width, height) and centre in metres from grid A1; the length runs along Z when `alongZ`. */
export interface S2Box {
  label: string;
  size: [number, number, number];
  x: number;
  z: number;
  alongZ: boolean;
}

/** Where the shooter stands and what the phone is. */
export interface S2View {
  onTableM: number;
  elevationDeg: number;
  azimuthDeg: number;
  rollDeg: number;
  width: number;
  height: number;
  focal35: number;
}

/** The camera of a case. It looks at the top centre of the box, so the aim is the middle of the picture, as on a still where the shooter aims the phone at the box. */
export function cameraOf(box: S2Box, view: S2View): Camera {
  return tableCamera(project, anchor, {
    target: [box.x, floorY + box.size[2], box.z],
    onTableM: view.onTableM,
    elevationDeg: view.elevationDeg,
    azimuthDeg: view.azimuthDeg,
    rollDeg: view.rollDeg,
    width: view.width,
    height: view.height,
    f: focalPixelsFrom35(view.focal35, view.width, view.height),
  });
}

/** Extent of a box along X and along Z, metres. */
export function footprint(box: Pick<S2Box, 'size' | 'alongZ'>): [number, number] {
  return box.alongZ ? [box.size[1], box.size[0]] : [box.size[0], box.size[1]];
}

/** True when the footprint lies inside the floor with `edge` metres to spare on every side. */
export function insideFloor(box: S2Box, edge: number): boolean {
  const [fx, fz] = footprint(box);
  return box.x - fx / 2 >= edge && box.x + fx / 2 <= floor.x - edge && box.z - fz / 2 >= edge && box.z + fz / 2 <= floor.z - edge;
}

/** The square kept clear round the code, in metres from grid A1: `print.codeClear` brought round `anchor.position`. */
function codeClearM(): { x0: number; x1: number; z0: number; z1: number } {
  const perM = 1000 / anchor.scaleDown;
  const cx = print.code.x + print.code.width / 2;
  const cy = print.code.y + print.code.height / 2;
  const r = print.codeClear;
  return {
    x0: anchor.position[0] + (r.x - cx) / perM,
    x1: anchor.position[0] + (r.x + r.width - cx) / perM,
    z0: anchor.position[2] + (r.y - cy) / perM,
    z1: anchor.position[2] + (r.y + r.height - cy) / perM,
  };
}

/** True when the footprint of the box overlaps the code's clear square. */
export function overlapsCode(box: S2Box): boolean {
  const [fx, fz] = footprint(box);
  const c = codeClearM();
  return box.x - fx / 2 < c.x1 && box.x + fx / 2 > c.x0 && box.z - fz / 2 < c.z1 && box.z + fz / 2 > c.z0;
}

/** Slab test: does the straight segment from `a` to `b` pass through the axis-aligned block? */
function segmentThroughBlock(a: V3, b: V3, min: V3, max: V3): boolean {
  let t0 = 0;
  let t1 = 1;
  for (let i = 0; i < 3; i++) {
    const lo = min[i] as number;
    const hi = max[i] as number;
    const from = a[i] as number;
    const d = (b[i] as number) - from;
    if (Math.abs(d) < 1e-12) {
      if (from < lo || from > hi) return false;
      continue;
    }
    let near = (lo - from) / d;
    let far = (hi - from) / d;
    if (near > far) [near, far] = [far, near];
    t0 = Math.max(t0, near);
    t1 = Math.min(t1, far);
    if (t0 > t1) return false;
  }
  return true;
}

/**
 * True when the four corners and the centre of the printed code each land inside the picture
 * with FRAME_BORDER of its width and height to spare, and the straight line from the camera to
 * each of them does not pass through the box. A case whose code is hidden by its own box or
 * cut by the frame would measure the camera work of the generator, not the product.
 */
export function codeInView(camera: Camera, box: S2Box): boolean {
  const half = (anchor.codeSize * anchor.scaleDown) / 2;
  const [px, , pz] = anchor.position;
  const points: V3[] = [
    [px - half, floorY, pz - half],
    [px + half, floorY, pz - half],
    [px + half, floorY, pz + half],
    [px - half, floorY, pz + half],
    [px, floorY, pz],
  ];
  const eye = cameraPosition(camera);
  const [fx, fz] = footprint(box);
  const min: V3 = [box.x - fx / 2, floorY, box.z - fz / 2];
  const max: V3 = [box.x + fx / 2, floorY + box.size[2], box.z + fz / 2];
  const bx = camera.width * FRAME_BORDER;
  const by = camera.height * FRAME_BORDER;
  for (const p of points) {
    const at = projectPoint(camera, p);
    if (at === undefined) return false;
    if (at[0] < bx || at[0] > camera.width - bx || at[1] < by || at[1] > camera.height - by) return false;
    if (segmentThroughBlock(eye, p, min, max)) return false;
  }
  return true;
}
