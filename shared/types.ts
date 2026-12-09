/** Core domain types shared by the browser and the server. Units are metres and radians. */

import type { Equipment } from './equipment.js';

export const STRUCTURE_KINDS = [
  'column',
  'beam',
  'plinth_beam',
  'slab',
  'wall',
  'chajja',
  'starter_bars',
  'guardrail',
  'scaffold',
  'props',
] as const;

export const EQUIPMENT_KINDS = ['pad', 'unit'] as const;

export const ELEMENT_KINDS = [...STRUCTURE_KINDS, ...EQUIPMENT_KINDS] as const;

export type StructureKind = (typeof STRUCTURE_KINDS)[number];
export type EquipmentKind = (typeof EQUIPMENT_KINDS)[number];

export function isEquipmentKind(kind: string): kind is EquipmentKind {
  return (EQUIPMENT_KINDS as readonly string[]).includes(kind);
}

export type ElementKind = (typeof ELEMENT_KINDS)[number];

export type Vec3 = [number, number, number];

/** One thing on the drawings: a column, a beam, a slab bay, a run of edge protection. */
export interface BuildingElement {
  /** Stable id, e.g. `COL-S0-B2`. Never shown to the model as free text to trust. */
  id: string;
  kind: ElementKind;
  /** Plain name a site engineer would say: "Column B2 · ground floor". */
  label: string;
  /** 0 = ground storey. */
  storey: number;
  /** Grid reference, e.g. `B2` or `B2-B3`. */
  grid: string;
  /** Centre of the element's bounding box in model coordinates. */
  center: Vec3;
  /** Full extents of the axis-aligned bounding box (x, y, z). */
  size: Vec3;
  /** Design data from the drawings and schedules. Values are short strings or numbers. */
  props: Record<string, string | number>;
}

export type AnchorKind = 'upright' | 'desk';

export interface FloorSheetInfo {
  /** The level whose floor this sheet shows. Level N is storey N: its floor is Project.levels[N]. */
  level: number;
  /** Name of the room the sheet shows, when the equipment list names one. */
  room?: string;
}

/** A printed QR sheet whose place in the model is known. */
export interface Anchor {
  id: string;
  label: string;
  kind: AnchorKind;
  /** Centre of the printed code in model coordinates (upright), or where the model origin sits (desk). */
  position: Vec3;
  /** Direction the code faces, as a rotation about the vertical axis. 0 faces +Z. */
  yaw: number;
  /** Side of the printed code in metres. */
  codeSize: number;
  /** 1 for life size; 100 means the model is drawn at 1:100 on the sheet. */
  scaleDown: number;
  /** Where a person stands to use it, for the virtual site. */
  stand?: { eye: Vec3; target: Vec3 };
  /** Where to fix the sheet on site, in words. */
  where: string;
  /** Set on a floor sheet: a desk sheet that lays one floor flat on a table. `position` is then the model point under the centre of the printed code, and the code is printed inside the floor. */
  floor?: FloorSheetInfo;
}

export interface Project {
  id: string;
  name: string;
  place: string;
  summary: string;
  /** Grid line positions along X (numbered grids 1, 2, 3…). */
  gridX: number[];
  /** Grid line positions along Z (lettered grids A, B, C…). */
  gridZ: number[];
  /** Finished floor levels in metres above ground; index 0 is the plinth. */
  levels: number[];
  elements: BuildingElement[];
  anchors: Anchor[];
  equipment?: Equipment;
  /** True when every record and plate of this project is sample data. A screen that shows any of it names the job, "Plant building, sample job". */
  sample?: boolean;
}

export const STOREY_NAMES = [
  'ground floor',
  'first floor',
  'second floor',
  'third floor',
  'fourth floor',
  'fifth floor',
  'sixth floor',
  'seventh floor',
] as const;

export function storeyName(storey: number): string {
  return STOREY_NAMES[storey] ?? `floor ${storey}`;
}

export function levelName(level: number): string {
  return `Level ${level}`;
}

export function levelNameHi(level: number): string {
  return `लेवल ${level}`;
}

export function gridLetter(index: number): string {
  // A, B, … Z, AA, AB … (drawings skip I and O, but a short demo grid never reaches them)
  let n = index;
  let out = '';
  do {
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return out;
}
