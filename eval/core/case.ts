// One case format for the three sets (measurement.md, sections 1 and 2), and the rule that seals half of them.
// Pure code, safe in a browser: no `node:` import, nothing from server/.
import { z } from 'zod';
import { UNIT_ANSWER } from '../../shared/words.js';

export const SET_IDS = ['S1', 'S2', 'S3'] as const;
export type SetId = (typeof SET_IDS)[number];

export const VIEW_IDS = ['P1', 'P2', 'P3', 'P4'] as const;
export type ViewId = (typeof VIEW_IDS)[number];

export const CASE_ID = /^(S1-P[1-4]|S[23]-\d{3})$/;

function checkedId(id: string): void {
  if (!CASE_ID.test(id)) throw new Error(`"${id}" is not a case id: it is S1-P1 to S1-P4, or S2- or S3- and three digits.`);
}

export function setOf(id: string): SetId {
  checkedId(id);
  return id.slice(0, 2) as SetId;
}

/** 'S1-P2' gives 2, 'S3-014' gives 14. */
export function caseNumber(id: string): number {
  checkedId(id);
  return id.startsWith('S1-') ? Number(id.slice(4)) : Number(id.slice(3));
}

export type Half = 'open' | 'sealed';

/** The sentence of the commit message that fixes the rule (measurement.md, section 2). */
export const SEAL_RULE = 'A case is sealed when the number in its id, divided by 4, leaves 2 or 3.';

export function halfOf(id: string): Half {
  const rest = caseNumber(id) % 4;
  return rest === 2 || rest === 3 ? 'sealed' : 'open';
}

/** The description a rendered case's picture was drawn from. The generator fills it in. */
export const RenderSchema = z.object({
  seed: z.number().int(),
  group: z.enum(['planned', 'other', 'off', 'line']),
  box: z.object({
    label: z.string(),
    size: z.tuple([z.number(), z.number(), z.number()]),
    x: z.number(),
    z: z.number(),
    alongZ: z.boolean(),
  }),
  view: z.object({
    onTableM: z.number(),
    elevationDeg: z.number(),
    azimuthDeg: z.number(),
    rollDeg: z.number(),
    width: z.number().int(),
    height: z.number().int(),
    focal35: z.number(),
  }),
});

/**
 * The file a person writes by hand. Field names are snake case, as measurement.md names them.
 * `.strict()`: a mistyped field name is a problem, never a missing truth.
 *
 * - `unit`: the tag of the box the phone aims at, or 'none' for a household device and for the table box that is on no order.
 * - `true_place`: a pad id, 'none' (off every pad), 'line' (across a pad line) or 'no_sheet' (the code covered or outside the frame).
 * - `true_spot_mm`: the centre of the box on the paper, millimetres from the lower left corner of the room outline,
 *   x to the right and y up the page (the frame a ruler gives).
 * - `aim`: where in the picture the box is, as fractions, only when it is not at the centre.
 * - `plate_text`: one string for each line of the plate, top to bottom, every character as printed.
 * - `plate_text_again`: the same typed a second time.
 * - `true_record`: `PO 1045 line 3, CH-02` or `On no order`.
 * - `render`: for a rendered case, the description its picture was drawn from.
 */
export const CaseFileSchema = z
  .object({
    id: z.string().regex(CASE_ID),
    view: z.enum(VIEW_IDS).optional(),
    unit: z.string().regex(/^(none|[A-Z]{1,3}-\d{2})$/).optional(),
    true_place: z.string().regex(/^(P-\d{1,2}|none|line|no_sheet)$/).optional(),
    true_spot_mm: z.tuple([z.number(), z.number()]).optional(),
    aim: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]).optional(),
    plate_text: z.array(z.string().min(1).max(120)).min(1).max(40).optional(),
    plate_text_again: z.array(z.string().min(1).max(120)).min(1).max(40).optional(),
    plate_kind: z.enum(['printed', 'household']).optional(),
    true_record: z.string().min(1).max(80).optional(),
    render: RenderSchema.optional(),
    note: z.string().max(280).optional(),
  })
  .strict();
export type CaseFile = z.infer<typeof CaseFileSchema>;

export interface StructureCase {
  set: 'S1';
  id: string;
  view: ViewId;
  note?: string;
}

export interface PlateTruth {
  text: string[];
  kind: 'printed' | 'household';
  true_record: string;
}

export interface PlacementCase {
  set: 'S2' | 'S3';
  id: string;
  unit: string;
  true_place: string;
  true_spot_mm?: [number, number];
  aim?: [number, number];
  plate?: PlateTruth;
  render?: CaseFile['render'];
  note?: string;
}

export type Case = StructureCase | PlacementCase;

export function isPad(truePlace: string): boolean {
  return truePlace.startsWith('P-');
}

/** The sentence is stated once, in shared/words.ts. */
export const ON_NO_ORDER: string = UNIT_ANSWER.noOrder.en;

const PLATE_FIELDS = ['plate_text', 'plate_text_again', 'plate_kind', 'true_record'] as const;
const STRUCTURE_FORBIDDEN = ['unit', 'true_place', 'true_spot_mm', 'aim', 'render', ...PLATE_FIELDS] as const;
const PRINTED_RECORD = /^PO \d+ line \d+, [A-Z]{1,3}-\d{2}$/;

export type ParsedCase = { ok: true; case: Case } | { ok: false; problems: string[] };

function shapeProblems(prefix: string, error: z.ZodError): string[] {
  const out: string[] = [];
  for (const issue of error.issues) {
    if (issue.code === 'unrecognized_keys') {
      for (const key of issue.keys) out.push(`${prefix}: unknown field "${key}".`);
    } else {
      const path = issue.path.map(String).join('.');
      out.push(`${prefix}: field "${path || 'file'}" ${issue.message}.`);
    }
  }
  return out;
}

export function parseCase(input: unknown, fileId?: string): ParsedCase {
  const rawId =
    typeof input === 'object' && input !== null && typeof (input as { id?: unknown }).id === 'string'
      ? (input as { id: string }).id
      : undefined;
  const prefix = rawId ?? fileId ?? 'case';
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, problems: [`${prefix}: the file is not an object with fields.`] };
  }

  const problems: string[] = [];
  const shape = CaseFileSchema.safeParse(input);
  if (!shape.success) problems.push(...shapeProblems(prefix, shape.error));
  if (fileId !== undefined && rawId !== undefined && rawId !== fileId) {
    problems.push(`${fileId}.json holds the id ${rawId}.`);
  }
  if (!shape.success) return { ok: false, problems };

  const f = shape.data;
  const id = f.id;
  const set = setOf(id);
  const problem = (text: string) => problems.push(`${id}: ${text}`);
  const present = (name: keyof CaseFile) => f[name] !== undefined;

  if (set === 'S1') {
    if (f.view === undefined) problem('view is required.');
    else if (id !== `S1-${f.view}`) problem(`view "${f.view}" does not belong to the id; the id must be S1-${f.view}.`);
    for (const name of STRUCTURE_FORBIDDEN) if (present(name)) problem(`field "${name}" does not belong to a structure view.`);
    if (problems.length > 0 || f.view === undefined) return { ok: false, problems };
    const c: StructureCase = { set: 'S1', id, view: f.view };
    if (f.note !== undefined) c.note = f.note;
    return { ok: true, case: c };
  }

  if (present('view')) problem('field "view" belongs only to a structure view.');

  if (set === 'S2') {
    if (f.unit === undefined) problem('unit is required.');
    if (f.true_place === undefined) problem('true_place is required.');
    if (f.true_spot_mm === undefined) problem('true_spot_mm is required.');
    if (f.render === undefined) problem('render is required.');
    if (f.true_place === 'no_sheet') problem('true_place "no_sheet" belongs only to the table stills.');
    for (const name of PLATE_FIELDS) if (present(name)) problem(`field "${name}" does not belong to a rendered case.`);
  } else {
    if (f.unit === undefined) problem('unit is required.');
    if (f.true_place === undefined) problem('true_place is required.');
    if (f.true_spot_mm === undefined && f.true_place !== undefined && f.true_place !== 'no_sheet') {
      problem('true_spot_mm is required unless true_place is "no_sheet".');
    }
    for (const name of PLATE_FIELDS) if (!present(name)) problem(`${name} is required.`);
    if (f.plate_text && f.plate_text_again) {
      const a = f.plate_text;
      const b = f.plate_text_again;
      for (let i = 0; i < Math.max(a.length, b.length); i++) {
        if (a[i] !== b[i]) {
          problem(`plate_text and plate_text_again differ at line ${i + 1}. Read the plate again before the shot.`);
          break;
        }
      }
    }
    if (f.plate_kind === 'household') {
      if (f.unit !== undefined && f.unit !== 'none') problem('a household plate needs unit "none".');
      if (f.true_record !== undefined && f.true_record !== ON_NO_ORDER) {
        problem(`a household plate needs true_record "${ON_NO_ORDER}".`);
      }
    } else if (f.plate_kind === 'printed' && f.true_record !== undefined) {
      if (f.true_record === ON_NO_ORDER) {
        if (f.unit !== undefined && f.unit !== 'none') problem(`true_record "${ON_NO_ORDER}" needs unit "none".`);
      } else if (!PRINTED_RECORD.test(f.true_record)) {
        problem(`true_record must be "${ON_NO_ORDER}" or like "PO 1045 line 3, CH-02".`);
      } else if (f.unit !== undefined && !f.true_record.endsWith(`, ${f.unit}`)) {
        problem(`true_record must end in ", ${f.unit}", the tag in unit.`);
      }
    }
  }

  if (problems.length > 0 || f.unit === undefined || f.true_place === undefined) return { ok: false, problems };

  const c: PlacementCase = { set, id, unit: f.unit, true_place: f.true_place };
  if (f.true_spot_mm !== undefined) c.true_spot_mm = f.true_spot_mm;
  if (f.aim !== undefined) c.aim = f.aim;
  if (set === 'S3' && f.plate_text && f.plate_kind && f.true_record) {
    c.plate = { text: f.plate_text, kind: f.plate_kind, true_record: f.true_record };
  }
  if (f.render !== undefined) c.render = f.render;
  if (f.note !== undefined) c.note = f.note;
  return { ok: true, case: c };
}

/** The plan's groups, for a report and never for a refusal. [name, first number, last number]. */
export const GROUPS = {
  S2: [['planned', 1, 80], ['other', 81, 128], ['off', 129, 164], ['line', 165, 200]],
  S3: [['planned', 1, 16], ['other', 17, 32], ['off', 33, 40], ['line', 41, 48], ['no_sheet', 49, 52], ['household', 53, 60]],
} as const;

export function groupOf(id: string): string | undefined {
  const set = setOf(id);
  if (set === 'S1') return undefined;
  const n = caseNumber(id);
  return GROUPS[set].find(([, from, to]) => n >= from && n <= to)?.[0];
}

function misfit(c: PlacementCase, group: string): string | undefined {
  switch (group) {
    case 'off': return c.true_place === 'none' ? undefined : 'off needs true_place "none"';
    case 'line': return c.true_place === 'line' ? undefined : 'line needs true_place "line"';
    case 'no_sheet': return c.true_place === 'no_sheet' ? undefined : 'no_sheet needs true_place "no_sheet"';
    case 'household': return c.plate?.kind === 'household' ? undefined : 'household needs plate_kind "household"';
    default: return isPad(c.true_place) ? undefined : `${group} needs a pad in true_place`;
  }
}

/** One line for each group (found against planned) and one for each case that does not fit its group. */
export function planNotes(cases: readonly Case[]): string[] {
  const notes: string[] = [];
  const placement = cases.filter((c): c is PlacementCase => c.set !== 'S1');
  for (const set of ['S2', 'S3'] as const) {
    const mine = placement.filter((c) => c.set === set);
    if (mine.length === 0) continue;
    for (const [group, from, to] of GROUPS[set]) {
      const found = mine.filter((c) => groupOf(c.id) === group).length;
      notes.push(`${set} ${group}: ${found} found of ${to - from + 1} planned.`);
    }
    for (const c of mine) {
      const group = groupOf(c.id);
      if (group === undefined) notes.push(`${c.id}: the number is outside every planned range of ${set}.`);
      else {
        const why = misfit(c, group);
        if (why) notes.push(`${c.id}: in the ${group} range, but ${why}.`);
      }
    }
  }
  return notes;
}
