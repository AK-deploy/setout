import type { Equipment, Pad } from '../equipment.js';
import { unitOnPad } from '../equipment.js';
import type { Corners, Intrinsics, Pose, Pt } from '../pose/pose.js';
import { refinePose } from '../pose/pose.js';
import { type FlatFrame, flatCamera } from './flat.js';
import type { AimAt, FocalSource, PlaceMargin, PoseEvidence } from './place.js';
import { type Ray, aimRay, hitLevel, rayElevationDeg } from './ray.js';

/**
 * The margin of a place. Everything here is geometry on the photograph in hand: the error the
 * corners of the sheet's code would carry through the pose, the height the aim ray is met at,
 * and the focal length when it was only assumed. It is what this photo's own error model gives.
 * It is not an accuracy and not a measurement; how often a place is right is measured elsewhere.
 */

/**
 * How many standard deviations of the spot's spread the pose part of the margin is. Chosen, not
 * measured, from the simulation of 8 Dec 2026 (see server/photo/pose.ts): the spot's error
 * divided by the spread predicted from the photo in hand was 1.9 at the 95th percentile and 2.5
 * at the 99th.
 */
export const PLACE_SIGMAS = 2.5;

/**
 * How far the assumed focal length may be out, either side, as a share. Chosen, not measured:
 * phone main cameras run from about 24 to 28 mm equivalent, which is 8% either side of the lens
 * that is assumed when the photo does not say.
 */
export const ASSUMED_FOCAL_DOUBT = 0.08;

/**
 * The least that the height of a unit is taken to be in doubt, metres in the room. Chosen, not
 * measured: a job whose units are all one height still has a pad that may carry a unit of
 * another make or a unit set on blocks.
 */
export const MIN_HEIGHT_DOUBT_M = 0.2;

/**
 * Corner noise, pixels, one standard deviation, per coordinate. Chosen, not measured: the
 * worst of the 0.01 to 0.15 px found on synthetic photographs once the corners are refined
 * against the whole pattern (see server/photo/pose.ts). Nobody has measured it on real photographs.
 */
export const ASSUMED_CORNER_NOISE = 0.15;

/**
 * The corner noise assumed when the pattern could not be fitted and the decoder's own corners
 * are all there is: on synthetic photos those were 0.2 to 0.7 px out when sharp, and worse
 * when soft. Chosen, not measured. Few poses survive this, which is the intent.
 */
export const UNREFINED_CORNER_NOISE = 0.7;

/**
 * The code's corners moved, one coordinate of one corner at a time by `sigma` pixels, and the
 * pose re-solved for each: eight poses, corner by corner, x then y. Ordinary first-order error
 * propagation, done numerically. `size` is the code's side, metres on the paper.
 */
export function nudgedPoses(pose: Pose, k: Intrinsics, corners: Corners, size: number, sigma: number): Pose[] {
  const out: Pose[] = [];
  for (let c = 0; c < 8; c++) {
    const nudged = corners.map((p) => [...p]) as Corners;
    const point = nudged[c >> 1] as Pt;
    point[c & 1] = (point[c & 1] as number) + sigma;
    out.push(refinePose(pose, nudged, k, size, 20));
  }
  return out;
}

/** The corner noise this evidence is judged at: the pattern-fitted corners, or the decoder's own. */
export const cornerNoiseOf = (e: PoseEvidence): number => (e.cornersRefined ? ASSUMED_CORNER_NOISE : UNREFINED_CORNER_NOISE);

const distance = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);

/**
 * One standard deviation of the spot where the aim ray meets the level `y`, metres in the room,
 * if each corner coordinate of the code is wrong by the assumed noise: the root of the summed
 * squared shifts of the hit over the eight nudged poses. Undefined when the ray does not meet
 * the level, for the pose as it is or for any nudged one.
 */
export function spotSpread(frame: FlatFrame, e: PoseEvidence, codeSize: number, aim: Pt, y: number): number | undefined {
  const base = hitLevel(aimRay(flatCamera(frame, e.pose, e.k), aim), y);
  if (!base) return undefined;
  let sum = 0;
  for (const moved of nudgedPoses(e.pose, e.k, e.corners, codeSize, cornerNoiseOf(e))) {
    const hit = hitLevel(aimRay(flatCamera(frame, moved, e.k), aim), y);
    if (!hit) return undefined;
    sum += distance(hit, base) ** 2;
  }
  return Math.sqrt(sum);
}

/**
 * How far the spot moves, metres in the room, when the focal length was only assumed: the pose
 * is solved again with the focal length 8% longer and 8% shorter, and the larger of the two moves
 * is taken. Zero when the focal length came from the photo or from the caller. Undefined when the
 * ray does not meet the level, for the pose as it is or for either of the two.
 */
export function focalShift(frame: FlatFrame, e: PoseEvidence, codeSize: number, aim: Pt, y: number): number | undefined {
  if (e.focalSource !== 'default') return 0;
  const base = hitLevel(aimRay(flatCamera(frame, e.pose, e.k), aim), y);
  if (!base) return undefined;
  let largest = 0;
  for (const factor of [1 + ASSUMED_FOCAL_DOUBT, 1 - ASSUMED_FOCAL_DOUBT]) {
    const k: Intrinsics = { ...e.k, f: e.k.f * factor };
    const hit = hitLevel(aimRay(flatCamera(frame, refinePose(e.pose, e.corners, k, codeSize, 30), k), aim), y);
    if (!hit) return undefined;
    largest = Math.max(largest, distance(hit, base));
  }
  return largest;
}

/** The height of the unit planned on the pad, or undefined when no unit is planned there. */
function plannedHeight(equipment: Equipment, pad: Pad | undefined): number | undefined {
  return pad === undefined ? undefined : unitOnPad(equipment, pad.id)?.height;
}

/** The middle of the lowest and the tallest unit of the job; 0 when the job has no unit. */
function middleHeight(equipment: Equipment): number {
  if (equipment.units.length === 0) return 0;
  const heights = equipment.units.map((u) => u.height);
  return (Math.min(...heights) + Math.max(...heights)) / 2;
}

/** The height of the unit above its pad that the aim ray is taken to meet: the planned unit's own, or the middle of the job's units. */
function unitPart(equipment: Equipment, pad: Pad | undefined): number {
  return plannedHeight(equipment, pad) ?? middleHeight(equipment);
}

/**
 * The height above the floor at which the aim ray is met, metres in the room. Aimed at a pad: the
 * pad's own height, or 0 on a table model, where a pad is print. Aimed at a unit: that, plus the
 * height of the unit planned on the pad; for a pad with no planned unit, or no pad, the middle of
 * the lowest and the tallest unit of the job (0 when the job has no unit).
 */
export function targetHeight(equipment: Equipment, pad: Pad | undefined, aimAt: AimAt, onTable: boolean): number {
  const base = pad === undefined || onTable ? 0 : pad.height;
  return aimAt === 'pad' ? base : base + unitPart(equipment, pad);
}

/**
 * How wrong the height of the unit may be, metres, because another unit of the job stands there:
 * the largest difference between the height used and any unit's height in the job, and at least
 * MIN_HEIGHT_DOUBT_M. The pad's own height is a fact of the job and takes no part.
 */
export function heightDoubt(equipment: Equipment, pad: Pad | undefined): number {
  const used = unitPart(equipment, pad);
  let largest = 0;
  for (const unit of equipment.units) largest = Math.max(largest, Math.abs(unit.height - used));
  return Math.max(largest, MIN_HEIGHT_DOUBT_M);
}

/**
 * A height wrong by `doubt` moves the spot by `doubt` over the tangent of the viewing angle, so
 * the margin widens as the view flattens.
 */
export function angleTerm(doubt: number, ray: Ray): number {
  const elevation = (rayElevationDeg(ray) * Math.PI) / 180;
  return elevation > 0 ? doubt / Math.tan(elevation) : Number.POSITIVE_INFINITY;
}

const round = (v: number, places: number): number => Math.round(v * 10 ** places) / 10 ** places;

export interface MarginParts {
  /** One standard deviation of the spot (`spotSpread`), metres in the room. */
  spread: number;
  /** `angleTerm`, metres in the room. */
  angle: number;
  /** `focalShift`, metres in the room. */
  focal: number;
  elevationDeg: number;
  focalSource: FocalSource;
  cornerNoisePx: number;
  /** The sheet's scale: 50 for 1:50. */
  scaleDown: number;
}

/** The margin as worked out for one photograph: the pose part, the angle part and the focal part, in the room and on the sheet. */
export function placeMargin(parts: MarginParts): PlaceMargin {
  const pose = PLACE_SIGMAS * parts.spread;
  const m = round(pose + parts.angle + parts.focal, 2);
  return {
    m,
    onSheetMm: round((m / parts.scaleDown) * 1000, 1),
    pose: round(pose, 3),
    angle: round(parts.angle, 3),
    focal: round(parts.focal, 3),
    elevationDeg: round(parts.elevationDeg, 1),
    focalSource: parts.focalSource,
    cornerNoisePx: parts.cornerNoisePx,
  };
}
