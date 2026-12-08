import type { Equipment, Pad } from '../equipment.js';
import { padRect, padsOnLevel, roomAt, signedInside } from '../equipment.js';
import type { FrameSpec } from '../frame.js';
import type { Pt } from '../pose/pose.js';
import type { PlannedAtPad } from '../records.js';
import type { Anchor, Project } from '../types.js';
import type { PlaceCamera } from './flat.js';
import { spotOnSheetMm } from './sheet.js';
import { aimRay, hitLevel } from './ray.js';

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
