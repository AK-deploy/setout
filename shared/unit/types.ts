import type { Box, Decision } from '../findings.js';
import type { ModelFailure, ModelOutcome, Usage } from '../api.js';
import type { AimAt, Place, PlaceBasis, PlaceCarry, PlacePose } from '../place/place.js';
import type { PlannedAtPad, UnitRecords } from '../records.js';

export const UNIT_OUTCOMES = ['right_unit_right_place', 'right_model_planned_elsewhere', 'on_no_order', 'cannot_read_plate', 'cannot_place'] as const;
export type UnitOutcome = (typeof UNIT_OUTCOMES)[number];
export const SIDE_ANSWERS = ['model_only', 'no_planned_pad'] as const;
export type SideAnswer = (typeof SIDE_ANSWERS)[number];
export const CANNOT_READ_REASONS = ['characters_hidden', 'glare', 'out_of_focus', 'too_small', 'no_plate_found'] as const;
export type CannotReadReason = (typeof CANNOT_READ_REASONS)[number];
export type HiddenPart = 'first' | 'last' | 'some';
export type PlateStatus = 'read' | 'cannot_read' | 'not_assessed' | 'not_asked' | 'reading';
export type NotAssessedReason = ModelOutcome | 'no_model' | 'server_error';
export type UnitBasis = PlaceBasis | 'text_matched_exactly' | 'seen_by_eye';
export type Pt = [number, number];                      // fractions of the stored photo, x then y
export interface PlateText { text: string; box?: Box }  // Box from shared/findings.ts: left, top, right, bottom, fractions
export interface PlatePart {
  status: PlateStatus;
  model?: PlateText; serial?: PlateText;                // status 'read' (serial absent when the plate carries none)
  readSoFar?: { model?: string; serial?: string };      // status 'cannot_read': the characters that were read
  box?: Box;
  reason?: CannotReadReason | NotAssessedReason;
  hidden?: HiddenPart;                                  // with characters_hidden
  failure?: ModelFailure;                               // status 'not_assessed', from the provider
  basis?: 'text_matched_exactly';                       // set when a comparison with a record was made
}
export interface Compared { record: 'order_line'; id: string; unit?: string; field: 'model' | 'serial'; recordText: string; plateText: string; match: boolean; differsAt?: number }
export interface NearLine { id: string; unit?: string; field: 'model' | 'serial'; recordText: string; plateText: string; differsAt: number }
export interface UnitRef { tag: string; what?: string; whatHi?: string; plannedPad?: string; plannedLevel?: number; plannedRoom?: string; plannedRoomHi?: string }
export type ProposalKind = 'delivery_issue' | 'drop_off_confirmed' | 'drop_off_not_free';
export interface Proposal {
  kind: ProposalKind; delivery: string;
  issue?: 'wrong_location';                             // delivery_issue
  pad?: string; standingUnit?: string; bookedUnit?: string; bookedDate?: string;   // drop_off_not_free
  decision?: Decision;                                  // approved is decision?.verdict === 'confirmed'
  withdrawn?: { at: string; by: string };               // by: the id of the check that saw the unit elsewhere
  sameAs?: string;                                      // drop_off_not_free already raised by that earlier check
}
export interface UnitCheck {
  id: string; createdAt: string; projectId: string; projectName: string; sample: boolean;
  aim: Pt; aimAt: AimAt; anchorId?: string;              // the sheet the caller named, if it named one
  outcome: UnitOutcome | SideAnswer | null;
  why?: 'no_serial_on_record' | 'no_serial_on_plate';   // with model_only
  place: Place; planned?: PlannedAtPad; pose?: PlacePose; carry?: PlaceCarry;
  plate: PlatePart;
  unit?: UnitRef; unitRecords?: UnitRecords; candidates: UnitRef[];
  compared: Compared[]; nearest: NearLine[]; submittalApproved?: boolean;
  proposals: Proposal[];
  withdrew: { check: string; pad: string; at: string }[];
  scene?: { padHull?: Pt[]; outlines: { id: string; kind: 'pad' | 'unit'; label: string; hull: Pt[]; depth: number }[] };
  recordsFrom: 'sample_job' | 'inline';
  mode: 'live' | 'standin'; model: string; usage: Usage; costUsd?: number; costInr?: number; durationMs: number; appVersion: string;
  width: number; height: number; hashes: { photo: string }; images: { photo: string; plate?: string };
}
