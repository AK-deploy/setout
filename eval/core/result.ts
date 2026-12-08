// The file one build writes for one set and one half: what it answered, case by case.
// It holds rows only. No total, rate or range is stored: they are worked out from the rows each time
// (eval/core/tally.ts), so a number cannot be typed in. Pure code: no `node:` import.
import { z } from 'zod';
import { FINDING_STATUSES } from '../../shared/findings.js';
import { BUILD_IDS, RESULT_SETS, type BuildId, type ResultSet } from './builds.js';
import { VIEW_IDS, type Half, type ViewId } from './case.js';
import type { PlaceCount } from './place.js';
import type { PlateCount } from './plate.js';
import type { AlarmRow, DefectRow } from './structure.js';

interface RowBase {
  id: string;
  /** ISO time. */
  at: string;
  /** The runner's own wall clock for the request, one decimal. */
  seconds: number;
}

export interface StructureRow extends RowBase {
  kind: 'structure';
  view: ViewId;
  runId: string;
  model: string;
  calls: number;
  costInr: number;
  serverMs: number;
  elements: number;
  sound: number;
  planted: DefectRow[];
  falseAlarms: AlarmRow[];
  plantedNotInCheck: string[];
  warnings: number;
}

export interface PlacementRow extends RowBase {
  kind: 'place';
  true_place: string;
  status: 'placed' | 'cannot_place';
  stated?: string;
  reason?: string;
  detail?: string;
  spotOnSheetMm?: [number, number];
  distanceMm?: number;
  marginM?: number;
  count: PlaceCount;
}

export interface PlateRow extends RowBase {
  kind: 'plate';
  plate_kind: 'printed' | 'household';
  true_record: string;
  status?: string;
  matched?: string;
  shown: string[];
  reason?: string;
  model?: string;
  calls?: number;
  costInr?: number;
  error?: string;
  count: PlateCount;
}

export interface BrokeRow extends RowBase {
  kind: 'broke';
  httpStatus?: number;
  error?: string;
  message: string;
  true_place?: string;
}

export type CaseRow = StructureRow | PlacementRow | PlateRow | BrokeRow;

export type StopWhy =
  | 'done'
  | 'limit'
  | 'unreachable'
  | 'model_busy'
  | 'budget_reached'
  | 'model_billing'
  | 'model_auth'
  | 'no_model'
  | 'too_many'
  | 'daily_cap'
  | 'no_session';

export interface Session {
  startedAt: string;
  endedAt?: string;
  url: string;
  runnerCommit: string;
  health: { version: string; mode: string; model: string; provider?: string };
  stopped?: { why: StopWhy; message: string; at?: string };
}

export interface BuildStamp {
  id: BuildId | 'working';
  commit: string;
  committedAt: string;
  dirty: boolean;
}

export interface ResultFile {
  format: 1;
  origin: 'runner' | 'stored_check';
  build: BuildStamp;
  set: ResultSet;
  half: Half;
  label?: string;
  casesSha256: string;
  planned: string[];
  excluded: { id: string; reason: string }[];
  canAsk: boolean;
  cannotAskWhy?: string;
  sessions: Session[];
  cases: CaseRow[];
}

const baseShape = {
  id: z.string(),
  at: z.string(),
  seconds: z.number(),
};

const DefectRowSchema = z.strictObject({
  defectId: z.string(),
  elementId: z.string(),
  defect: z.enum(['missing', 'shifted', 'resized']),
  n: z.number(),
  status: z.enum(FINDING_STATUSES),
  confidence: z.number(),
  secondLook: z.enum(['none', 'agreed', 'cleared', 'unsure', 'raised', 'disagreed', 'unfinished']),
  handoff: z.boolean(),
  claim: z.enum(['everything', 'presence']),
  count: z.enum(['caught', 'handed', 'passed_wrongly', 'not_checked', 'not_assessed']),
});

const AlarmRowSchema = z.strictObject({
  n: z.number(),
  elementId: z.string(),
  status: z.enum(FINDING_STATUSES),
  confidence: z.number(),
});

const StructureRowSchema = z.strictObject({
  ...baseShape,
  kind: z.literal('structure'),
  view: z.enum(VIEW_IDS),
  runId: z.string(),
  model: z.string(),
  calls: z.number(),
  costInr: z.number(),
  serverMs: z.number(),
  elements: z.number(),
  sound: z.number(),
  planted: z.array(DefectRowSchema),
  falseAlarms: z.array(AlarmRowSchema),
  plantedNotInCheck: z.array(z.string()),
  warnings: z.number(),
});

const PlacementRowSchema = z.strictObject({
  ...baseShape,
  kind: z.literal('place'),
  true_place: z.string(),
  status: z.enum(['placed', 'cannot_place']),
  stated: z.string().optional(),
  reason: z.string().optional(),
  detail: z.string().optional(),
  spotOnSheetMm: z.tuple([z.number(), z.number()]).optional(),
  distanceMm: z.number().optional(),
  marginM: z.number().optional(),
  count: z.enum(['right', 'wrong', 'cannot_place']),
});

const PlateRowSchema = z.strictObject({
  ...baseShape,
  kind: z.literal('plate'),
  plate_kind: z.enum(['printed', 'household']),
  true_record: z.string(),
  status: z.string().optional(),
  matched: z.string().optional(),
  shown: z.array(z.string()),
  reason: z.string().optional(),
  model: z.string().optional(),
  calls: z.number().optional(),
  costInr: z.number().optional(),
  error: z.string().optional(),
  count: z.enum(['right', 'wrong', 'refused', 'no_answer']),
});

const BrokeRowSchema = z.strictObject({
  ...baseShape,
  kind: z.literal('broke'),
  httpStatus: z.number().optional(),
  error: z.string().optional(),
  message: z.string(),
  true_place: z.string().optional(),
});

const SessionSchema = z.strictObject({
  startedAt: z.string(),
  endedAt: z.string().optional(),
  url: z.string(),
  runnerCommit: z.string(),
  health: z.strictObject({
    version: z.string(),
    mode: z.string(),
    model: z.string(),
    provider: z.string().optional(),
  }),
  stopped: z
    .strictObject({
      why: z.enum([
        'done',
        'limit',
        'unreachable',
        'model_busy',
        'budget_reached',
        'model_billing',
        'model_auth',
        'no_model',
        'too_many',
        'daily_cap',
        'no_session',
      ]),
      message: z.string(),
      at: z.string().optional(),
    })
    .optional(),
});

const BuildStampSchema = z.strictObject({
  id: z.enum([...BUILD_IDS, 'working']),
  commit: z.string(),
  committedAt: z.string(),
  dirty: z.boolean(),
});

export const ResultFileSchema: z.ZodType<ResultFile> = z.strictObject({
  format: z.literal(1),
  origin: z.enum(['runner', 'stored_check']),
  build: BuildStampSchema,
  set: z.enum(RESULT_SETS as [ResultSet, ...ResultSet[]]),
  half: z.enum(['open', 'sealed']),
  label: z
    .string()
    .regex(/^[a-z0-9-]{1,24}$/)
    .optional(),
  casesSha256: z.string(),
  planned: z.array(z.string()),
  excluded: z.array(z.strictObject({ id: z.string(), reason: z.string() })),
  canAsk: z.boolean(),
  cannotAskWhy: z.string().optional(),
  sessions: z.array(SessionSchema),
  cases: z.array(
    z.discriminatedUnion('kind', [StructureRowSchema, PlacementRowSchema, PlateRowSchema, BrokeRowSchema]),
  ),
});

/** `final.S3-plates.sealed.json`, or with a label before `.json`: `final.S1.open.claude.json`. */
export function resultFileName(build: string, set: ResultSet, half: Half, label?: string): string {
  return label ? `${build}.${set}.${half}.${label}.json` : `${build}.${set}.${half}.json`;
}

/** Only a sealed, unlabelled runner file of a tagged build may fill a cell of the table. */
export function isBoardFile(f: ResultFile): boolean {
  return (
    f.origin === 'runner' &&
    f.half === 'sealed' &&
    f.label === undefined &&
    (BUILD_IDS as readonly string[]).includes(f.build.id)
  );
}
