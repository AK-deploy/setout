import { z } from 'zod';
import { ELEMENT_KINDS } from './types.js';
import { LANGUAGE_CODES } from './languages.js';
import { isRealDay } from './day.js';
import { EquipmentSchema, FloorSheetPlacementSchema } from './equipment.js';
import type { Finding } from './findings.js';

/** Most elements one check will judge. Each is judged on its own close-up, so this bounds cost, not legibility. */
export const MAX_MARKS = 96;
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
export const MAX_IMAGE_PIXELS = 4_000_000;

const fraction = z.number().min(0).max(1);

export const MarkSchema = z.object({
  n: z.number().int().min(1).max(MAX_MARKS),
  elementId: z.string().min(1).max(64),
  /** Where the visible part of the element sits in the design render: left, top, right, bottom as fractions. */
  box: z.tuple([fraction, fraction, fraction, fraction]),
  /**
   * The element's design outline as seen by the camera: a convex polygon of [x, y] points in
   * fractions of the frame. Points may lie a little outside the frame.
   */
  hull: z.array(z.tuple([z.number().min(-1).max(2), z.number().min(-1).max(2)])).min(3).max(12),
  /** Share of the picture the element covers. */
  area: fraction,
  /** Metres from the camera to the element's centre. */
  depth: z.number().min(0).max(100000).optional(),
});
export type Mark = z.infer<typeof MarkSchema>;

export const RunViewSchema = z.object({
  /** Focal length in pixels of the check's pictures. */
  focalPx: z.number().min(1).max(100000),
  /** The median distance, in metres, to the elements judged. */
  atM: z.number().min(0.01).max(100000),
  /** The camera on plan in model metres (x, z). */
  eye: z.tuple([z.number(), z.number()]),
  /** Where the camera looks, on plan (x, z): normalised, or [0, 0] for a camera that looks straight down. */
  towards: z.tuple([z.number(), z.number()]),
  /** Only for an uploaded photograph. */
  outlineErrorCm: z.number().min(0).max(100000).optional(),
  /**
   * Only for a simulated view: how far off the outlines of a photograph taken from this view are expected to be, at atM, by
   * the photo check's own error model (the code's corners located to 0.15 px at the size of the check's picture). Absent
   * when the sheet's code is not whole in the picture.
   */
  photoErrorCm: z.number().min(0).max(100000).optional(),
  /** The distance to the printed code. */
  codeDistanceM: z.number().min(0).max(100000).optional(),
});
export type RunView = z.infer<typeof RunViewSchema>;

export const CheckMetaSchema = z.object({
  projectId: z.string().min(1).max(64),
  anchorId: z.string().min(1).max(32),
  source: z.enum(['virtual', 'live', 'upload']),
  marks: z.array(MarkSchema).min(1).max(MAX_MARKS),
  width: z.number().int().min(160).max(4096),
  height: z.number().int().min(160).max(4096),
  view: RunViewSchema.optional(),
});
export type CheckMeta = z.infer<typeof CheckMetaSchema>;

export interface Usage {
  calls: number;
  /** Every prompt token, cached or not. */
  inputTokens: number;
  /** Every token written, thinking included. */
  outputTokens: number;
  /** The part of inputTokens read from the provider's cache. */
  cacheReadTokens?: number;
  /** The part of inputTokens written to the provider's cache. */
  cacheWriteTokens?: number;
  /** The part of outputTokens spent thinking. */
  thinkingTokens?: number;
  /** Absent when no price was applied. */
  costUsd?: number;
}

export const PROVIDER_NAMES = ['anthropic', 'gemini', 'none'] as const;
export type ProviderName = (typeof PROVIDER_NAMES)[number];

export const MODEL_OUTCOMES = ['budget_reached', 'timeout', 'refused', 'busy', 'billing', 'auth', 'invalid', 'incomplete'] as const;
export type ModelOutcome = (typeof MODEL_OUTCOMES)[number];

/** Why a model call gave no answer. The reason is typed so a screen or a tool can say it. */
export interface ModelFailure {
  outcome: ModelOutcome;
  message: string;
  seconds?: number;
  category?: string | null;
  spentUsd?: number;
  capUsd?: number;
  retryAfterSeconds?: number;
}

export interface ModelFailureCount extends ModelFailure {
  calls: number;
  elements: number;
}

export interface CheckRun {
  id: string;
  createdAt: string;
  projectId: string;
  projectName: string;
  anchorId: string;
  source: CheckMeta['source'];
  /** `live` when a real model answered. `standin` is the stored word for no model connected: such a check holds no findings. */
  mode: 'live' | 'standin';
  model: string;
  appVersion: string;
  durationMs: number;
  usage: Usage;
  costUsd: number;
  costInr: number;
  width: number;
  height: number;
  marks: Mark[];
  findings: Finding[];
  /** Every repair our code made to the model's answer. */
  warnings: string[];
  /** SHA-256 of the two pictures the check was made from. */
  hashes: { photo: string; design: string };
  /** Paths of the stored pictures: the site photo and the design drawn from the same position. */
  images: { photo: string; design: string };
  /** Model calls of this check that gave no answer, one entry per kind of failure. */
  modelFailures?: ModelFailureCount[];
  view?: RunView;
  /** How many first-look calls the check made and how many got no answer. Absent on a check with no model and on checks stored earlier. */
  firstLooks?: { calls: number; failed: number };
}

export const DecisionSchema = z.object({
  verdict: z.enum(['confirmed', 'dismissed']),
  note: z.string().max(280).optional(),
});

export const IssueDraftRequestSchema = z.object({
  runId: z.string().min(1).max(64),
  n: z.number().int().min(1).max(MAX_MARKS),
  language: z.enum(LANGUAGE_CODES).default('en'),
});

export const IssueFieldsSchema = z.object({
  title: z.string().min(1).max(160),
  location: z.string().min(1).max(200),
  description: z.string().min(1).max(1200),
  action: z.string().min(1).max(600),
});
export type IssueFields = z.infer<typeof IssueFieldsSchema>;

export const IssueSaveSchema = IssueFieldsSchema.extend({
  runId: z.string().min(1).max(64),
  n: z.number().int().min(1).max(MAX_MARKS),
  language: z.enum(LANGUAGE_CODES).default('en'),
  assignee: z.string().max(80).optional(),
});

export interface Issue extends IssueFields {
  id: string;
  createdAt: string;
  runId: string;
  n: number;
  elementId: string;
  elementLabel: string;
  severity: Finding['severity'];
  language: string;
  assignee?: string;
  /** True when the text is the model's draft as edited and saved by a person. */
  drafted: boolean;
}

export const ReportRequestSchema = z.object({
  projectId: z.string().min(1).max(64),
  language: z.enum(LANGUAGE_CODES).default('en'),
  /** Local calendar day, `YYYY-MM-DD`, and the browser's offset from UTC in minutes. */
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isRealDay, 'The day is not a calendar day.'),
  tzOffsetMinutes: z.number().int().min(-840).max(840).default(-330),
  weather: z.string().max(80).optional(),
  labour: z.string().max(200).optional(),
});

export const ReportSchema = z.object({
  headline: z.string().min(1).max(200),
  safety: z.array(z.string().max(400)).max(12),
  deviations: z.array(z.string().max(400)).max(20),
  progress: z.array(z.string().max(400)).max(12),
  actions: z.array(z.string().max(400)).max(12),
});
export type Report = z.infer<typeof ReportSchema>;

export const AskRequestSchema = z.object({
  projectId: z.string().min(1).max(64),
  elementId: z.string().min(1).max(64),
  question: z.string().min(2).max(300),
  language: z.enum(LANGUAGE_CODES).default('en'),
});

export interface Answer {
  answer: string;
  /** Names of the element's own fields the answer rests on, checked against the real field names. */
  cited: string[];
  /** True when the element's data does not hold the answer. */
  unknown: boolean;
}

export const FrameSpecSchema = z.object({
  baysX: z.array(z.number()).min(1).max(12),
  baysZ: z.array(z.number()).min(1).max(12),
  plinth: z.number(),
  storeyHeights: z.array(z.number()).min(1).max(8),
  column: z.object({ x: z.number(), z: z.number() }),
  beam: z.object({ width: z.number(), depth: z.number() }),
  slabThickness: z.number(),
  wallThickness: z.number(),
  concreteGrade: z.string().min(1).max(20),
  steelGrade: z.string().min(1).max(20),
  columnBars: z.string().max(80),
  columnTies: z.string().max(80),
  beamBars: z.string().max(80),
  slabBars: z.string().max(80),
  stage: z.object({
    castStoreys: z.number().int(),
    columnsAbove: z.boolean(),
    brickworkStoreys: z.number().int(),
    edgeProtection: z.boolean(),
    scaffold: z.enum(['none', 'front', 'rear', 'left', 'right']),
    proppedBays: z.array(z.string().regex(/^\d{1,2}:\d{1,2}$/)).max(60),
  }),
});

export const AnchorPlacementSchema = z.object({
  /** Grid intersection of the column the sheet is fixed to, e.g. `B2`. */
  node: z.string().regex(/^[A-Z]{1,2}\d{1,2}$/),
  /** Which face of the column the sheet is on. */
  face: z.enum(['north', 'south', 'east', 'west']),
  /** Height of the code's centre above the plinth, metres. */
  height: z.number().min(0.3).max(2.5),
});
export type AnchorPlacement = z.infer<typeof AnchorPlacementSchema>;

export const ProjectCreateSchema = z.object({
  name: z.string().min(2).max(80),
  place: z.string().max(80).default(''),
  spec: FrameSpecSchema,
  anchors: z.array(AnchorPlacementSchema).min(1).max(8),
  equipment: EquipmentSchema.optional(),
  floorSheets: z.array(FloorSheetPlacementSchema).max(8).optional(),
});
export type ProjectCreate = z.infer<typeof ProjectCreateSchema>;

export const ELEMENT_KIND_ENUM = z.enum(ELEMENT_KINDS);

export interface Health {
  ok: true;
  version: string;
  /** The commit the server was started from; null when it was not told one. */
  commit: string | null;
  /** `live` when a model is connected, `no_model` when none is: a check then holds no findings. */
  mode: 'live' | 'no_model';
  model: string;
  store: string;
  region: string;
  retentionDays: number;
  provider?: ProviderName;
}

export interface Limits {
  checksLeftToday: number;
  textLeftToday: number;
}

export interface ApiError {
  error: string;
  message: string;
  retryAfterSeconds?: number;
  outcome?: ModelOutcome;
}
