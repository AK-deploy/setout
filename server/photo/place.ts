import { isFloorSheet } from '../../shared/place/sheet.js';
import { cameraElevationDeg } from '../../shared/place/flat.js';
import { type AimAt, type CannotPlace, type CannotPlaceReason, type PlaceAnswer, placeFirst } from '../../shared/place/place.js';
import type { BuyerRecords } from '../../shared/records.js';
import { plannedAtPad } from '../../shared/records.js';
import { jobRecords, loadProject } from '../projects.js';
import type { Store } from '../store.js';
import { type Located, type Refusal, decodePhoto, locateSheet, refuse } from './locate.js';

/**
 * A place from one photograph of the floor sheet lying on a table: which pad the phone is aimed
 * at, and what the buyer's records plan there. No model is asked; nothing is kept.
 */
export interface PlaceInput {
  projectId: string;
  photo: Buffer;
  anchorId?: string;
  /** The aim point as fractions of the upright picture, x then y. The centre when left out. */
  aim?: [number, number];
  aimAt?: AimAt;
  horizontalFovDeg?: number;
  /** The buyer's records, already validated. The sample job's own when left out and the project is the sample job. */
  records?: BuyerRecords;
  carry?: string;
  session?: string;
}

export type PlaceResult = { ok: true; answer: PlaceAnswer; located?: Located } | Refusal;

/** The finder's own reasons: no sheet of this project's floor sheets could be taken from the picture. */
const FINDER_REASONS: ReadonlySet<string> = new Set(['no_code', 'not_a_sheet', 'other_project', 'unknown_anchor', 'not_a_floor_sheet', 'other_anchor']);

/** What a pose that cannot be trusted is called when a place is asked for. */
const POSE_REASONS: Partial<Record<string, CannotPlaceReason>> = {
  poor_fit: 'sheet_not_flat',
  code_too_small: 'code_too_small',
  too_low: 'view_too_low',
  two_poses: 'camera_not_trusted',
  no_solution: 'camera_not_trusted',
};

export async function placeFromPhoto(deps: { store: Store; now?: () => Date }, input: PlaceInput): Promise<PlaceResult> {
  const aim = input.aim ?? [0.5, 0.5];
  if (!aim.every((v) => Number.isFinite(v) && v >= 0 && v <= 1)) return refuse('bad_request', 'The aim point must be two numbers between 0 and 1: across the picture, then down it.');
  if (input.horizontalFovDeg !== undefined && !(input.horizontalFovDeg >= 10 && input.horizontalFovDeg <= 140)) {
    return refuse('bad_request', 'The field of view must be between 10 and 140 degrees.');
  }

  const project = await loadProject(deps.store, input.projectId);
  if (!project) return refuse('no_project', 'No project with this id. The link may be mistyped.');
  if (!project.equipment || !project.anchors.some(isFloorSheet)) {
    return refuse('no_floor_sheet_in_project', 'This project has no floor sheet, so nothing can be placed by position.');
  }

  const decoded = await decodePhoto(input.photo);
  if ('ok' in decoded) return decoded;

  const found = locateSheet(project, decoded, { anchorId: input.anchorId, horizontalFovDeg: input.horizontalFovDeg, want: 'floor' });
  const base = { projectId: project.id, projectName: project.name, sample: project.sample === true };
  if (!found.ok) {
    // No sheet, or a pose that cannot be trusted, is an answer to the question, not an error.
    let cannot: CannotPlace | undefined;
    if (FINDER_REASONS.has(found.reason)) {
      cannot = { status: 'cannot_place', reason: 'no_sheet_in_view', detail: found.reason };
    } else if (found.reason === 'pose_unreliable' && found.detail !== undefined) {
      const reason = POSE_REASONS[found.detail];
      if (reason) cannot = { status: 'cannot_place', reason, detail: found.detail };
    }
    if (!cannot) return found;
    return { ok: true, answer: { ...base, place: cannot, modelCalls: 0 } };
  }

  const { located } = found;
  const place = placeFirst({ project, anchor: located.anchor, camera: located.camera, aim: [aim[0] * located.width, aim[1] * located.height], aimAt: input.aimAt });
  const planned = place.pad && project.equipment ? plannedAtPad(project.equipment, input.records ?? jobRecords(project.id), place.pad.id) : undefined;
  const answer: PlaceAnswer = {
    ...base,
    place,
    ...(planned ? { planned } : {}),
    modelCalls: 0,
    pose: {
      sheet: located.anchor.id,
      onTableM: Math.hypot(...located.pose.t),
      reprojectionErrorPx: located.reprojectionErrorPx,
      focalSource: located.focalSource,
      focalPx: located.k.f,
      codeSizePx: located.codeSizePx,
      cornersRefined: located.cornersRefined,
      elevationDeg: cameraElevationDeg(located.pose),
    },
  };
  return { ok: true, answer, located };
}
