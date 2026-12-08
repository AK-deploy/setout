import type { Equipment, Pad } from '../equipment.js';
import { padRect, padsOnLevel, roomAt, signedInside } from '../equipment.js';
import type { FrameSpec } from '../frame.js';
import type { Corners, Intrinsics, Pose, Pt } from '../pose/pose.js';
import type { PlannedAtPad } from '../records.js';
import type { Anchor, Project } from '../types.js';
import { type PlaceCamera, flatFrame } from './flat.js';
import { angleTerm, cornerNoiseOf, focalShift, heightDoubt, placeMargin, spotSpread, targetHeight } from './margin.js';
import { spotOnSheetMm } from './sheet.js';
import { aimRay, hitLevel, rayElevationDeg } from './ray.js';

/** Where the camera position came from: placed by the sheet's code ('placed_by_geometry') or from the photo before this one. */
export type PlaceBasis = 'placed_by_geometry' | 'placed_from_photo_before';

/** What the person says the centre mark is on: the top of a unit, or a bare pad. */
export type AimAt = 'unit' | 'pad';

export const CANNOT_PLACE_REASONS = [
  'no_sheet_in_view',
  'code_covered',
  'between_two_pads',
  'at_pad_edge',
  'sheet_not_flat',
  'code_too_small',
  'view_too_low',
  'camera_not_trusted',
] as const;
export type CannotPlaceReason = (typeof CANNOT_PLACE_REASONS)[number];

export type FocalSource = 'exif' | 'caller' | 'default';

export interface PadRef {
  id: string;
  level: number;
  room?: string;
  roomHi?: string;
}

export interface PlaceMargin {
  /** Metres in the room. */
  m: number;
  /** The same on the 1:50 sheet, millimetres. */
  onSheetMm: number;
  /** The three parts of m. */
  pose: number;
  angle: number;
  focal: number;
  elevationDeg: number;
  focalSource: FocalSource;
  cornerNoisePx: number;
}

export interface Placed {
  status: 'placed';
  basis: PlaceBasis;
  sheet: string;
  level: number;
  room?: string;
  roomHi?: string;
  /** Absent: in the room, on no planned pad. */
  pad?: PadRef;
  spot?: { x: number; z: number };
  /** Millimetres on the paper from the top-left corner of the code, x then y. */
  spotOnSheetMm?: [number, number];
  aimAt: AimAt;
  margin?: PlaceMargin;
  carried?: { takenAt: string; ageSeconds: number };
}

export interface CannotPlace {
  status: 'cannot_place';
  reason: CannotPlaceReason;
  /** The finder's or the pose's own reason code. */
  detail?: string;
  sheet?: string;
  level?: number;
  room?: string;
  roomHi?: string;
  /** One pad for at_pad_edge, two for between_two_pads. */
  pads?: string[];
  margin?: PlaceMargin;
  aimAt?: AimAt;
}

export type Place = Placed | CannotPlace;

export interface PlacePose {
  sheet: string;
  /** Camera to the centre of the code, metres on the table. */
  onTableM: number;
  reprojectionErrorPx: number;
  focalSource: FocalSource;
  focalPx: number;
  codeSizePx: number;
  cornersRefined: boolean;
  elevationDeg: number;
}

export interface PlaceCarry {
  token: string;
  expiresAt: string;
  seconds: number;
}

export interface PlaceAnswer {
  projectId: string;
  projectName: string;
  /** True when the records and plates of this project are sample data. */
  sample: boolean;
  place: Place;
  /** What the records plan at the pad, when a pad is stated. */
  planned?: PlannedAtPad;
  modelCalls: 0;
  pose?: PlacePose;
  carry?: PlaceCarry;
}

export interface PlaceGeometry {
  project: Project;
  /** A floor sheet of the project. */
  anchor: Anchor;
  camera: PlaceCamera;
  /** The aim point in pixels of the picture the camera describes. */
  aim: Pt;
  aimAt?: AimAt;
}

/**
 * What the pose of the sheet's code stands on, kept so that its error can be worked out for the
 * photograph in hand: the pose, the intrinsics it was solved with, the corners it was solved from,
 * whether those corners were fitted to the whole pattern, and where the focal length came from.
 */
export interface PoseEvidence {
  pose: Pose;
  k: Intrinsics;
  corners: Corners;
  cornersRefined: boolean;
  focalSource: FocalSource;
}

/** The distance from a point to a rectangle: 0 inside. */
const distanceTo = (pad: Pad, x: number, z: number): number => Math.max(0, -signedInside(padRect(pad), x, z));

/**
 * The pad of that level with the smallest distance from the spot to its rectangle (0 inside).
 * On a tie the earlier in the list. Undefined when the level has no pad.
 */
export function nearestPad(equipment: Equipment, level: number, spot: { x: number; z: number }): { pad: Pad; distance: number } | undefined {
  let best: { pad: Pad; distance: number } | undefined;
  for (const pad of padsOnLevel(equipment, level)) {
    const distance = distanceTo(pad, spot.x, spot.z);
    if (best === undefined || distance < best.distance) best = { pad, distance };
  }
  return best;
}

/**
 * `roomAt` reads only the bay widths of a frame. A project keeps its grid lines, so the widths
 * are taken back from them.
 */
function bays(grid: number[]): number[] {
  return grid.slice(1).map((v, i) => v - (grid[i] as number));
}

function roomOf(project: Project, equipment: Equipment, level: number, x: number, z: number) {
  const spec = { baysX: bays(project.gridX), baysZ: bays(project.gridZ) } as FrameSpec;
  return roomAt(spec, equipment, level, x, z);
}

/**
 * Place by position, the first version: the pad nearest to where the aim ray meets the floor.
 * It has no margin and refuses no pad. It does not know the height of what the aim point is
 * on, so it is put off by a tall unit; the full version (`decidePlace`) corrects for that.
 */
export function placeFirst(g: PlaceGeometry): Placed {
  const { project, anchor } = g;
  const equipment = project.equipment;
  if (!anchor.floor || !equipment) throw new Error('Place by position needs a floor sheet of a project with an equipment list.');
  const level = anchor.floor.level;
  const aimAt = g.aimAt ?? 'unit';
  const spot = hitLevel(aimRay(g.camera, g.aim), project.levels[level] as number);
  const out: Placed = { status: 'placed', basis: 'placed_by_geometry', sheet: anchor.id, level, aimAt };
  if (!spot) return out;
  out.spot = spot;
  out.spotOnSheetMm = spotOnSheetMm(anchor, spot.x, spot.z);
  const near = nearestPad(equipment, level, spot);
  const room = near ? roomOf(project, equipment, level, near.pad.x, near.pad.z) : roomOf(project, equipment, level, spot.x, spot.z);
  if (room) {
    out.room = room.name;
    if (room.nameHi !== undefined) out.roomHi = room.nameHi;
  }
  if (near) {
    out.pad = { id: near.pad.id, level, ...(out.room !== undefined ? { room: out.room } : {}), ...(out.roomHi !== undefined ? { roomHi: out.roomHi } : {}) };
  }
  return out;
}

/**
 * Place by position, the full rule, as pure geometry. The aim ray is met at the height of the unit
 * planned on each pad of the level, and a margin is worked out for that pad from this photograph's
 * own error (`placeMargin`). Inside one pad by more than its margin: that pad. Within the margin of
 * the line of a pad and nothing else: Cannot place, naming that pad (`at_pad_edge`). Within the
 * margin of two pads: Cannot place, naming both (`between_two_pads`). Within the margin of none:
 * the room, on no planned pad. A ray that does not go down to the height it is to be met at cannot
 * be placed at all (`view_too_low`). Nothing here falls back to the nearest pad.
 */
export function decidePlace(g: PlaceGeometry, e: PoseEvidence): Place {
  const { project, anchor } = g;
  const equipment = project.equipment;
  if (!anchor.floor || !equipment) throw new Error('Place by position needs a floor sheet of a project with an equipment list.');
  const level = anchor.floor.level;
  const floor = project.levels[level] as number;
  const aimAt = g.aimAt ?? 'unit';
  const onTable = anchor.scaleDown !== 1;
  const frame = flatFrame(anchor, project);
  const ray = aimRay(g.camera, g.aim);
  const elevationDeg = rayElevationDeg(ray);
  const sigma = cornerNoiseOf(e);

  const marginAt = (pad: Pad | undefined, y: number) => {
    const spread = spotSpread(frame, e, anchor.codeSize, g.aim, y);
    const focal = focalShift(frame, e, anchor.codeSize, g.aim, y);
    if (spread === undefined || focal === undefined) return undefined;
    const angle = aimAt === 'unit' ? angleTerm(heightDoubt(equipment, pad), ray) : 0;
    return placeMargin({ spread, angle, focal, elevationDeg, focalSource: e.focalSource, cornerNoisePx: sigma, scaleDown: anchor.scaleDown });
  };

  const codeRoom = roomOf(project, equipment, level, anchor.position[0], anchor.position[2]);
  const cannot = (reason: CannotPlaceReason, extra: Partial<CannotPlace> = {}): CannotPlace => ({
    status: 'cannot_place',
    reason,
    sheet: anchor.id,
    level,
    ...(codeRoom ? { room: codeRoom.name, ...(codeRoom.nameHi !== undefined ? { roomHi: codeRoom.nameHi } : {}) } : {}),
    aimAt,
    ...extra,
  });
  const tooLow = (): CannotPlace => cannot('view_too_low', { detail: 'the aim ray does not go down to the height of the unit' });

  const pads = padsOnLevel(equipment, level);
  const found: { pad: Pad; s: number; spot: { x: number; z: number }; margin: PlaceMargin }[] = [];
  for (const pad of pads) {
    const y = floor + targetHeight(equipment, pad, aimAt, onTable);
    const spot = hitLevel(ray, y);
    const margin = spot ? marginAt(pad, y) : undefined;
    if (!spot || !margin) return tooLow();
    const s = signedInside(padRect(pad), spot.x, spot.z);
    if (s >= -margin.m) found.push({ pad, s, spot, margin });
  }

  const placed = (pad: Pad | undefined, spot: { x: number; z: number }, margin: PlaceMargin): Placed => {
    const room = pad ? roomOf(project, equipment, level, pad.x, pad.z) : roomOf(project, equipment, level, spot.x, spot.z);
    const out: Placed = { status: 'placed', basis: 'placed_by_geometry', sheet: anchor.id, level, aimAt, spot, spotOnSheetMm: spotOnSheetMm(anchor, spot.x, spot.z), margin };
    if (room) {
      out.room = room.name;
      if (room.nameHi !== undefined) out.roomHi = room.nameHi;
    }
    if (pad) out.pad = { id: pad.id, level, ...(out.room !== undefined ? { room: out.room } : {}), ...(out.roomHi !== undefined ? { roomHi: out.roomHi } : {}) };
    return out;
  };

  if (found.length === 0) {
    const y = floor + targetHeight(equipment, undefined, aimAt, onTable);
    const spot = hitLevel(ray, y);
    const margin = spot ? marginAt(undefined, y) : undefined;
    if (!spot || !margin) return tooLow();
    return placed(undefined, spot, margin);
  }
  if (found.length === 1) {
    const one = found[0] as (typeof found)[number];
    if (one.s > one.margin.m) return placed(one.pad, one.spot, one.margin);
    return cannot('at_pad_edge', { pads: [one.pad.id], margin: one.margin });
  }
  // Two or more within reach: the two nearest to being inside, named in the order of the equipment list. Neither is picked.
  const two = [...found].sort((a, b) => b.s - a.s).slice(0, 2).sort((a, b) => equipment.pads.indexOf(a.pad) - equipment.pads.indexOf(b.pad));
  const [a, b] = two as [(typeof found)[number], (typeof found)[number]];
  return cannot('between_two_pads', { pads: [a.pad.id, b.pad.id], margin: a.margin.m >= b.margin.m ? a.margin : b.margin });
}
