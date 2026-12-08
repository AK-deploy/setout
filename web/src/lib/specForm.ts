import type { AnchorPlacement } from '../../../shared/api';
import { DEMO_SPEC } from '../../../shared/demo';
import { type FrameSpec, type ScaffoldFace, SpecError, validateSpec } from '../../../shared/frame';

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
  edgeProtection: boolean;
  scaffold: ScaffoldFace;
  anchors: AnchorPlacement[];
}

export const BLANK_FORM: SpecForm = {
  name: '',
  place: '',
  baysX: '3600, 4200, 3600',
  baysZ: '4000, 4500',
  storeys: '4',
  storeyHeight: '3000',
  plinth: '450',
  columnX: '230',
  columnZ: '450',
  beamWidth: '230',
  beamDepth: '450',
  slab: '125',
  concreteGrade: 'M25',
  steelGrade: 'Fe 500D',
  columnBars: DEMO_SPEC.columnBars,
  castStoreys: '2',
  columnsAbove: true,
  brickworkStoreys: '1',
  edgeProtection: true,
  scaffold: 'none',
  anchors: [{ node: 'A1', face: 'south', height: 1.2 }],
};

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
    concreteGrade: form.concreteGrade.trim() || 'M25',
    steelGrade: form.steelGrade.trim() || 'Fe 500D',
    columnBars: form.columnBars.trim() || 'As per schedule',
    columnTies: DEMO_SPEC.columnTies,
    beamBars: DEMO_SPEC.beamBars,
    slabBars: DEMO_SPEC.slabBars,
    stage: {
      castStoreys: count(form.castStoreys, 'Storeys cast'),
      columnsAbove: form.columnsAbove,
      brickworkStoreys: count(form.brickworkStoreys, 'Storeys with brickwork'),
      edgeProtection: form.edgeProtection,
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
