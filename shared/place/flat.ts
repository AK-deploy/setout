import type { Anchor, Project } from '../types.js';
import { type Mat3, type V3, mul3, mulVec, transpose3 } from '../pose/linalg.js';
import type { Intrinsics, Pose } from '../pose/pose.js';

/**
 * How a model point maps to a sheet that lies flat. The code's own frame is as in
 * shared/pose/pose.ts: origin at the centre of the code, x to the right and y up as printed,
 * z out of the paper. Everything that needs the layout of a flat sheet (the printed page, the
 * still-photo path, the live view) reads it from here, so they cannot disagree.
 */

/** Takes model axes to code axes: model X along the code's x, model Z down the page, model up out of the paper. */
export const FLAT_TURN: Mat3 = [1, 0, 0, 0, 0, -1, 0, 1, 0];

export interface FlatFrame {
  /** The model point the sheet is laid out from. */
  origin: V3;
  /** 50 for 1:50. */
  scale: number;
  /** Where `origin` sits on the paper, metres right and up from the code's centre. */
  offset: [number, number];
}

export function flatFrame(anchor: Anchor, project: Project): FlatFrame {
  if (anchor.kind !== 'desk') throw new Error(`Sheet ${anchor.id} is not a flat sheet.`);
  const origin: V3 = [anchor.position[0], anchor.position[1], anchor.position[2]];
  if (anchor.floor) return { origin, scale: anchor.scaleDown, offset: [0, 0] };
  // The present desk sheet D1: the building stands on the page behind the code, lifted by half its depth.
  const depth = project.gridZ[project.gridZ.length - 1] ?? 0;
  return { origin, scale: anchor.scaleDown, offset: [0, anchor.codeSize / 2 + 0.02 + depth / (2 * anchor.scaleDown)] };
}

/** Model point to the code's frame, metres on the paper. */
export function modelToSheet(frame: FlatFrame, p: V3): V3 {
  const c = mulVec(FLAT_TURN, [p[0] - frame.origin[0], p[1] - frame.origin[1], p[2] - frame.origin[2]]);
  return [c[0] / frame.scale + frame.offset[0], c[1] / frame.scale + frame.offset[1], c[2] / frame.scale];
}

/** The inverse of `modelToSheet`. */
export function sheetToModel(frame: FlatFrame, c: V3): V3 {
  const m = mulVec(transpose3(FLAT_TURN), [(c[0] - frame.offset[0]) * frame.scale, (c[1] - frame.offset[1]) * frame.scale, c[2] * frame.scale]);
  return [m[0] + frame.origin[0], m[1] + frame.origin[1], m[2] + frame.origin[2]];
}

/** The same map as 16 numbers, row by row, ready for `new THREE.Matrix4().set(...)`. */
export function flatSheetMatrix(anchor: Anchor, project: Project): number[] {
  const frame = flatFrame(anchor, project);
  const k = 1 / frame.scale;
  const rows: number[][] = [0, 1, 2].map((i) => {
    const row = [FLAT_TURN[i * 3] ?? 0, FLAT_TURN[i * 3 + 1] ?? 0, FLAT_TURN[i * 3 + 2] ?? 0].map((v) => v * k);
    const shift = row[0]! * -frame.origin[0] + row[1]! * -frame.origin[1] + row[2]! * -frame.origin[2] + (i === 0 ? frame.offset[0] : i === 1 ? frame.offset[1] : 0);
    return [...row, shift];
  });
  return [...rows.flat(), 0, 0, 0, 1];
}

/** The first five fields of server/render/raster.ts `Camera`, so a `Camera` can be passed where a `PlaceCamera` is asked for. */
export interface PlaceCamera {
  /** Model to camera rotation, row-major. */
  r: Mat3;
  t: V3;
  f: number;
  cx: number;
  cy: number;
}

/**
 * The camera of a pose (code to camera) in model metres. Dividing camera coordinates by a
 * positive number moves no pixel, so scaling the pose's metres on paper up to model metres
 * leaves the picture as it was.
 */
export function flatCamera(frame: FlatFrame, pose: Pose, k: Intrinsics): PlaceCamera {
  const r = mul3(pose.r, FLAT_TURN);
  const lifted = mulVec(pose.r, [frame.offset[0], frame.offset[1], 0]);
  const ro = mulVec(r, frame.origin);
  const t: V3 = [
    frame.scale * (lifted[0] + pose.t[0]) - ro[0],
    frame.scale * (lifted[1] + pose.t[1]) - ro[1],
    frame.scale * (lifted[2] + pose.t[2]) - ro[2],
  ];
  return { r, t, f: k.f, cx: k.cx, cy: k.cy };
}

/** The camera's height above the paper's plane, as an angle in degrees. */
export function cameraElevationDeg(pose: Pose): number {
  const c = mulVec(transpose3(pose.r), pose.t);
  const eye: V3 = [-c[0], -c[1], -c[2]];
  return (Math.atan2(eye[2], Math.hypot(eye[0], eye[1])) * 180) / Math.PI;
}
