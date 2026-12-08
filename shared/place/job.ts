import { z } from 'zod';
import { FrameSpecSchema } from '../api.js';
import { floorSheetAnchors } from '../anchors.js';
import type { FrameSpec } from '../frame.js';
import { frameGrids, frameLevels, generateFrame } from '../frame.js';
import type { Equipment, FloorSheetPlacement } from '../equipment.js';
import { EquipmentError, EquipmentSchema, FloorSheetPlacementSchema, equipmentElements, validateEquipment } from '../equipment.js';
import type { Project } from '../types.js';
import type { BuyerRecords, RecordProblem } from '../records.js';
import { BuyerRecordsSchema, validateRecords } from '../records.js';

/** One box of the finale table: a real size, the two lines of its plate and why it is there. */
export interface TableBox {
  label: string;
  unit?: string;
  /** Real size, metres: length, width, height. */
  size: [number, number, number];
  /** The two lines of the plate on the top face: model, serial. */
  plate: [string, string];
  why: string;
}

/** A job as one file: the building, the pads, the units, the buyer's records and, for a sample, the table boxes. */
export interface JobFile {
  sample: boolean;
  id: string;
  name: string;
  place: string;
  spec: FrameSpec;
  floorSheets: FloorSheetPlacement[];
  equipment: Equipment;
  records: BuyerRecords;
  tableBoxes?: TableBox[];
}

const TableBoxSchema = z.strictObject({
  label: z.string().min(1).max(60),
  unit: z.string().min(1).max(60).optional(),
  size: z.tuple([z.number().positive(), z.number().positive(), z.number().positive()]),
  plate: z.tuple([z.string().min(1).max(60), z.string().min(1).max(60)]),
  why: z.string().min(1).max(200),
});

export const JobFileSchema = z.strictObject({
  sample: z.boolean(),
  id: z.string().regex(/^[a-z0-9-]{1,64}$/),
  name: z.string().min(2).max(80),
  place: z.string().max(80),
  spec: FrameSpecSchema,
  floorSheets: z.array(FloorSheetPlacementSchema).max(50),
  equipment: EquipmentSchema,
  records: BuyerRecordsSchema,
  tableBoxes: z.array(TableBoxSchema).max(50).optional(),
});

const dotted = (path: ReadonlyArray<PropertyKey>) => path.map((p) => String(p)).join('.');

/** Reads a job file. Every problem is typed; nothing is repaired or filled in. */
export function parseJobFile(input: unknown): { ok: true; job: JobFile } | { ok: false; problems: RecordProblem[] } {
  const parsed = JobFileSchema.safeParse(input);
  if (!parsed.success) {
    const problems: RecordProblem[] = [];
    for (const issue of parsed.error.issues) {
      if (issue.code === 'unrecognized_keys') {
        for (const key of issue.keys) {
          problems.push({ path: dotted([...issue.path, key]), code: 'shape', message: `Unrecognized key: "${key}"` });
        }
        continue;
      }
      problems.push({ path: dotted(issue.path), code: 'shape', message: issue.message });
    }
    return { ok: false, problems };
  }
  const job = parsed.data as JobFile;

  const records = validateRecords(job.records);
  if (!records.ok) return { ok: false, problems: records.problems.map((p) => ({ ...p, path: p.path ? `records.${p.path}` : 'records' })) };

  try {
    validateEquipment(job.spec, job.equipment);
  } catch (error) {
    if (error instanceof EquipmentError) return { ok: false, problems: [{ path: 'equipment', code: 'shape', message: error.message }] };
    throw error;
  }
  return { ok: true, job };
}

/**
 * The job as a project: the frame first, so its numbering in the ID pass does not move, then
 * the pads and units. A job has no upright sheets and no D1: its anchors are its floor sheets.
 */
export function jobProject(job: JobFile): Project {
  validateEquipment(job.spec, job.equipment);
  const { gridX, gridZ } = frameGrids(job.spec);
  const storeys = job.spec.storeyHeights.length;
  const summary = `${job.sample ? 'Sample job. ' : ''}G+${storeys - 1} RCC frame, ${job.spec.baysX.length} × ${job.spec.baysZ.length} bays. ${job.equipment.pads.length} pads and ${job.equipment.units.length} planned units.`;
  return {
    id: job.id,
    name: job.name,
    place: job.place,
    summary,
    gridX,
    gridZ,
    levels: frameLevels(job.spec),
    elements: [...generateFrame(job.spec), ...equipmentElements(job.spec, job.equipment)],
    anchors: floorSheetAnchors(job.spec, job.equipment, job.floorSheets),
    equipment: job.equipment,
    sample: job.sample,
  };
}
