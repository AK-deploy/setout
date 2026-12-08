import type { Anchor, BuildingElement, Project, Vec3 } from './types.js';
import { type FrameSpec, frameGrids, frameLevels, generateFrame } from './frame.js';

/** The built-in site: a G+3 residential block, frame cast to the second floor. */
export const DEMO_SPEC: FrameSpec = {
  baysX: [3.6, 4.2, 3.6],
  baysZ: [4.0, 4.5],
  plinth: 0.45,
  storeyHeights: [3.0, 3.0, 3.0, 3.0],
  column: { x: 0.23, z: 0.45 },
  beam: { width: 0.23, depth: 0.45 },
  slabThickness: 0.125,
  wallThickness: 0.23,
  concreteGrade: 'M25',
  steelGrade: 'Fe 500D',
  columnBars: '4 nos. 16 mm + 4 nos. 12 mm',
  columnTies: '8 mm @ 150 c/c, 100 c/c near joints',
  beamBars: '2 nos. 16 mm top, 3 nos. 16 mm bottom',
  slabBars: '8 mm @ 150 c/c both ways',
  stage: {
    castStoreys: 2,
    columnsAbove: true,
    brickworkStoreys: 1,
    edgeProtection: true,
    scaffold: 'left',
    proppedBays: ['0:0', '1:0'],
  },
};

export const DEMO_PROJECT_ID = 'shanti-a';

function facing(from: Vec3, to: Vec3): number {
  return Math.atan2(to[0] - from[0], to[2] - from[2]);
}

/** How far the sheet stands ahead of the person and to their left, metres. */
export const SHEET_AHEAD = 1.5;
export const SHEET_LEFT = 0.6;

/**
 * An upright sheet on a stand near where the person stands, facing them. It is ahead and to
 * the left, so it is in the picture when they look at the building without hiding the work.
 */
function standAnchor(id: string, label: string, where: string, eye: Vec3, target: Vec3): Anchor {
  const dx = target[0] - eye[0];
  const dz = target[2] - eye[2];
  const d = Math.hypot(dx, dz) || 1;
  const ahead: [number, number] = [dx / d, dz / d];
  const right: [number, number] = [-ahead[1], ahead[0]];
  const position: Vec3 = [eye[0] + ahead[0] * SHEET_AHEAD - right[0] * SHEET_LEFT, eye[1] - 0.3, eye[2] + ahead[1] * SHEET_AHEAD - right[1] * SHEET_LEFT];
  return {
    id,
    label,
    kind: 'upright',
    position,
    yaw: facing(position, eye),
    codeSize: 0.16,
    scaleDown: 1,
    stand: { eye, target },
    where,
  };
}

export function demoAnchors(): Anchor[] {
  return [
    standAnchor('P1', 'P1 · front, left corner', 'On a stand at the site gate, 1.3 m above the ground', [-4.5, 1.6, 21.5], [5.4, 5.0, 4.5]),
    standAnchor('P2', 'P2 · front, right corner', 'On a stand by the material yard, 1.3 m above the ground', [16.5, 1.6, 21.5], [6.0, 5.0, 4.5]),
    standAnchor('P3', 'P3 · rear face', 'On a stand by the rear compound wall, 1.3 m above the ground', [7.2, 1.6, -15.5], [5.7, 5.0, 3.5]),
    standAnchor('P4', 'P4 · neighbouring terrace', 'On a bracket off the parapet of the next block’s terrace, looking down on the working slab', [17.6, 9.3, 14.2], [5.4, 6.0, 4.2]),
    {
      id: 'D1',
      label: 'D1 · desk sheet, 1:100',
      kind: 'desk',
      position: [5.7, 0, 4.25],
      yaw: 0,
      codeSize: 0.06,
      scaleDown: 100,
      where: 'Flat on a table. The block stands on the page at 1:100.',
    },
  ];
}

export function buildProject(
  id: string,
  name: string,
  place: string,
  summary: string,
  spec: FrameSpec,
  anchors: Anchor[],
): Project {
  const { gridX, gridZ } = frameGrids(spec);
  return { id, name, place, summary, gridX, gridZ, levels: frameLevels(spec), elements: generateFrame(spec), anchors };
}

export function demoProject(): Project {
  return buildProject(
    DEMO_PROJECT_ID,
    'Shanti Residency · Block A',
    'Baner, Pune',
    'G+3 residential block, RCC frame on a 3 × 2 bay grid. Frame cast to the second floor; ground-floor brickwork up.',
    DEMO_SPEC,
    demoAnchors(),
  );
}

export type DefectKind = 'missing' | 'shifted' | 'resized';

/** A difference between the drawings and what was put up, planted on purpose in the virtual site. */
export interface Defect {
  id: string;
  elementId: string;
  kind: DefectKind;
  /** For `shifted`: how far the element moved, metres. */
  shift?: Vec3;
  /** For `resized`: the size it was built to, metres. */
  size?: Vec3;
  /** What happened, in a site engineer's words. */
  story: string;
}

export const DEMO_DEFECTS: Defect[] = [
  { id: 'D01', elementId: 'COL-S2-B3', kind: 'missing', story: 'Second-floor column B3 was not cast with the others.' },
  { id: 'D02', elementId: 'COL-S0-C2', kind: 'shifted', shift: [0.4, 0, 0], story: 'Ground-floor column C2 was set out 400 mm off its grid line.' },
  { id: 'D03', elementId: 'BM-S1-C2-C3', kind: 'resized', size: [4.2, 0.23, 0.23], story: 'Front beam C2-C3 at second-floor level was cast 230 mm deep, not 450 mm.' },
  { id: 'D04', elementId: 'GRD-S1-C1-C2', kind: 'missing', story: 'Edge guardrail C1-C2 on the working slab was taken down and not put back.' },
  { id: 'D05', elementId: 'GRD-S1-A4-B4', kind: 'missing', story: 'No guardrail along edge A4-B4 of the working slab.' },
  { id: 'D06', elementId: 'SLB-S1-B2', kind: 'missing', story: 'Slab bay B2-C3 at second-floor level was left out of the pour.' },
  { id: 'D07', elementId: 'WAL-S0-A2-A3', kind: 'missing', story: 'Rear wall panel A2-A3 on the ground floor has not been built.' },
  { id: 'D08', elementId: 'CHJ-S0-C2-C3', kind: 'missing', story: 'The chajja over the front window C2-C3 was not cast.' },
  { id: 'D09', elementId: 'STB-S2-A1', kind: 'missing', story: 'Starter bars above column A1 were cut off flush with the concrete.' },
  { id: 'D10', elementId: 'COL-S1-A4', kind: 'shifted', shift: [0, 0, 0.45], story: 'First-floor column A4 stands 450 mm off the column below it.' },
  { id: 'D11', elementId: 'STB-S2-B3', kind: 'missing', story: 'No starter bars at B3, because the column under them was never cast.' },
];

/** The elements as they were actually put up: the design with the defects applied. */
export function applyDefects(elements: BuildingElement[], defects: Defect[]): BuildingElement[] {
  const byElement = new Map(defects.map((d) => [d.elementId, d]));
  const out: BuildingElement[] = [];
  for (const el of elements) {
    const d = byElement.get(el.id);
    if (!d) {
      out.push(el);
      continue;
    }
    if (d.kind === 'missing') continue;
    if (d.kind === 'shifted' && d.shift) {
      out.push({ ...el, center: [el.center[0] + d.shift[0], el.center[1] + d.shift[1], el.center[2] + d.shift[2]] });
      continue;
    }
    if (d.kind === 'resized' && d.size) {
      // Keep the top face where it was: a shallow beam still meets the slab.
      const top = el.center[1] + el.size[1] / 2;
      out.push({ ...el, size: d.size, center: [el.center[0], top - d.size[1] / 2, el.center[2]] });
      continue;
    }
    out.push(el);
  }
  return out;
}
