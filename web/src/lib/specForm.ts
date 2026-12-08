import type { AnchorPlacement } from '../../../shared/api';
import { type FrameSpec, type ScaffoldFace, SpecError, validateSpec } from '../../../shared/frame';
import type { DrawingReading, FieldKey } from '../../../shared/reading';
import { plain } from '../../../shared/words';
import { ROW_ORDER } from '../ui/setup/reader';

/** The project form as the person types it: millimetres as on the drawings, kept as text until checked. */
export interface SpecForm {
  name: string;
  place: string;
  baysX: string;
  baysZ: string;
  storeys: string;
  storeyHeight: string;
  plinth: string;
  columnX: string;
  columnZ: string;
  beamWidth: string;
  beamDepth: string;
  slab: string;
  concreteGrade: string;
  steelGrade: string;
  columnBars: string;
  castStoreys: string;
  columnsAbove: boolean;
  brickworkStoreys: string;
  edgeProtection: '' | 'yes' | 'no';
  scaffold: ScaffoldFace | '';
  anchors: AnchorPlacement[];
}

/** A form with nothing in it: no value, no fact chosen, no sheet. Nothing here is the sample project's. */
export const BLANK_FORM: SpecForm = {
  name: '',
  place: '',
  baysX: '',
  baysZ: '',
  storeys: '',
  storeyHeight: '',
  plinth: '',
  columnX: '',
  columnZ: '',
  beamWidth: '',
  beamDepth: '',
  slab: '',
  concreteGrade: '',
  steelGrade: '',
  columnBars: '',
  castStoreys: '',
  columnsAbove: false,
  brickworkStoreys: '',
  edgeProtection: '',
  scaffold: '',
  anchors: [],
};

/** Where the draft of this page is kept. The draft of the old page ('draftProject') has other fields: it is removed when the page opens and never read. */
export const DRAFT_KEY = 'draftProject2';

/** What is still missing from a form before a project can be saved. */
export type FormGap = FieldKey | 'name' | 'castStoreys' | 'brickworkStoreys' | 'edgeProtection' | 'scaffold' | 'anchors';

/** The gaps of a form, in the order a person fills it: the name, the thirteen values, the four facts, the sheets. */
export function gapsOf(form: SpecForm): FormGap[] {
  const gaps: FormGap[] = [];
  if (form.name.trim().length < 2) gaps.push('name');
  for (const key of ROW_ORDER) if (form[key].trim() === '') gaps.push(key);
  if (form.castStoreys.trim() === '') gaps.push('castStoreys');
  if (form.brickworkStoreys.trim() === '') gaps.push('brickworkStoreys');
  if (form.edgeProtection === '') gaps.push('edgeProtection');
  if (form.scaffold === '') gaps.push('scaffold');
  if (form.anchors.length === 0) gaps.push('anchors');
  return gaps;
}

/**
 * The form after a reading: every field the reading holds replaces the form's value; a value the drawing did not give keeps
 * what the person had typed (nothing, when nothing); the title becomes the name only while the name is empty.
 */
export function formOfReading(form: SpecForm, reading: DrawingReading): SpecForm {
  const next: SpecForm = { ...form };
  const missing = new Set<FieldKey>(reading.missing);
  for (const field of reading.fields) if (!missing.has(field.key)) next[field.key] = field.value;
  const title = plain(reading.title).trim().slice(0, 80);
  if (form.name.trim() === '' && title !== '') next.name = title;
  return next;
}

/**
 * The one rule of the blocked save: 'need' while a value still needs the person, else the first gap, else 'problem' when the
 * numbers do not make a building, else nothing, and the project can be saved.
 */
export function saveBlock(form: SpecForm, need: readonly FieldKey[], problem: string | undefined): { key: 'need' | FormGap | 'problem' } | undefined {
  if (need.length > 0) return { key: 'need' };
  const [gap] = gapsOf(form);
  if (gap !== undefined) return { key: gap };
  if (problem !== undefined) return { key: 'problem' };
  return undefined;
}

export class FormError extends Error {}

/** "3600, 4200 3600" in millimetres to [3.6, 4.2, 3.6] in metres. */
export function parseBays(text: string, what: string): number[] {
  const parts = text.split(/[\s,;]+/).filter(Boolean);
  if (parts.length === 0) throw new FormError(`${what}: enter at least one bay width in mm.`);
  return parts.map((p) => {
    const mm = Number(p);
    if (!Number.isFinite(mm) || mm <= 0) throw new FormError(`${what}: “${p}” is not a width in mm.`);
    return mm / 1000;
  });
}

function mm(text: string, what: string): number {
  const v = Number(text);
  if (text.trim() === '' || !Number.isFinite(v)) throw new FormError(`${what} must be a number in mm.`);
  return v / 1000;
}

function count(text: string, what: string): number {
  const v = Number(text);
  if (text.trim() === '' || !Number.isInteger(v) || v < 0) throw new FormError(`${what} must be a whole number.`);
  return v;
}

/** The spec the form describes. Throws a FormError or SpecError with a message to show. */
export function toSpec(form: SpecForm): FrameSpec {
  // A fault of the caller, which asks gapsOf first. Never shown.
  if (form.edgeProtection === '' || form.scaffold === '') throw new Error('toSpec needs a form with no gap.');
  const storeys = count(form.storeys, 'Number of storeys');
  if (storeys < 1 || storeys > 8) throw new FormError('Number of storeys must be between 1 and 8.');
  const spec: FrameSpec = {
    baysX: parseBays(form.baysX, 'Bays along the numbered grid'),
    baysZ: parseBays(form.baysZ, 'Bays along the lettered grid'),
    plinth: mm(form.plinth, 'Plinth height'),
    storeyHeights: Array.from({ length: storeys }, () => mm(form.storeyHeight, 'Storey height')),
    column: { x: mm(form.columnX, 'Column width'), z: mm(form.columnZ, 'Column depth') },
    beam: { width: mm(form.beamWidth, 'Beam width'), depth: mm(form.beamDepth, 'Beam depth') },
    slabThickness: mm(form.slab, 'Slab thickness'),
    wallThickness: 0.23,
    concreteGrade: form.concreteGrade.trim(),
    steelGrade: form.steelGrade.trim(),
    columnBars: form.columnBars.trim(),
    // The form does not ask for these three, and the sample project's bars are not this project's.
    columnTies: '',
    beamBars: '',
    slabBars: '',
    stage: {
      castStoreys: count(form.castStoreys, 'Storeys cast'),
      columnsAbove: form.columnsAbove,
      brickworkStoreys: count(form.brickworkStoreys, 'Storeys with brickwork'),
      edgeProtection: form.edgeProtection === 'yes',
      scaffold: form.scaffold,
      proppedBays: [],
    },
  };
  validateSpec(spec);
  return spec;
}

export function describeError(e: unknown): string {
  if (e instanceof FormError || e instanceof SpecError) return e.message;
  return e instanceof Error ? e.message : 'The numbers do not make a building.';
}
