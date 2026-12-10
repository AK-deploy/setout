/** The one place that reads a stored check and a project for drawing: every screen rings, scales and locates the same way. */
import type { CheckRun } from '../../../../shared/api';
import type { Finding } from '../../../../shared/findings';
import { gridLetter, type BuildingElement, type Project } from '../../../../shared/types';
import type { OutlineMark } from './design';
import type { GridLine, PlanMark, PlanViewpoint } from './keyplan';
import type { RingItem } from './rings';

/** What a picture's scale is made of: the focal length in picture pixels, the distance it was judged at, and the placement error when the check carries it. */
export interface PictureScale {
  focalPx: number;
  atM: number;
  errorCm?: number;
}

/** The rings of the findings in `need`, in that order. The caller decides which findings need a person. A number with no mark is left out. */
export function ringItems(run: CheckRun, need: readonly number[], labelFor: (f: Finding) => string): RingItem[] {
  const items: RingItem[] = [];
  for (const n of need) {
    const finding = run.findings.find((f) => f.n === n);
    const mark = run.marks.find((m) => m.n === n);
    if (!finding || !mark) continue;
    items.push({ n, hull: mark.hull, box: mark.box, cannot: finding.status === 'cannot_judge', ...(finding.status === 'as_designed' ? { ok: true } : {}), label: labelFor(finding) });
  }
  return items;
}

/**
 * Every mark with its kind and its depth. The kind is the finding's when the run holds a finding of that number, else the kind of the mark's element in the project
 * (a check made with no model has marks and no findings). A mark with neither has no kind to mask by and is left out.
 */
export function outlineMarks(run: CheckRun, project?: Pick<Project, 'elements'>): OutlineMark[] {
  const marks: OutlineMark[] = [];
  for (const m of run.marks) {
    const kind = run.findings.find((f) => f.n === m.n)?.kind ?? project?.elements.find((e) => e.id === m.elementId)?.kind;
    if (kind === undefined) continue;
    marks.push({ n: m.n, kind, hull: m.hull, ...(m.depth !== undefined ? { depth: m.depth } : {}) });
  }
  return marks;
}

/** Every mark of the run has a distance from the camera. */
export function hasDepth(run: CheckRun): boolean {
  return run.marks.every((m) => typeof m.depth === 'number');
}

/** Focal length and distance of the check; the error figure only on an uploaded photograph. Undefined when the run stored no view. */
export function scaleOfRun(run: CheckRun): PictureScale | undefined {
  const view = run.view;
  if (!view) return undefined;
  return {
    focalPx: view.focalPx,
    atM: view.atM,
    ...(run.source === 'upload' && typeof view.outlineErrorCm === 'number' ? { errorCm: view.outlineErrorCm } : {}),
  };
}

/** Where the camera stood and looked, on plan. Undefined when the run stored none, or when it looks straight down (no direction on plan). */
export function viewpointOfRun(run: CheckRun): PlanViewpoint | undefined {
  const view = run.view;
  if (!view) return undefined;
  if (view.towards[0] === 0 && view.towards[1] === 0) return undefined;
  return { at: view.eye, towards: view.towards, label: run.anchorId };
}

/** The grid of a project as the key plan names it: numbers along x, letters along z. */
export function planGrid(project: Project): { gridX: GridLine[]; gridZ: GridLine[] } {
  return {
    gridX: project.gridX.map((at, i) => ({ name: String(i + 1), at })),
    gridZ: project.gridZ.map((at, i) => ({ name: gridLetter(i), at })),
  };
}

/** The footprint of an element on plan, metres. */
export function planMarkOf(el: Pick<BuildingElement, 'center' | 'size'>): PlanMark {
  return { x: el.center[0] - el.size[0] / 2, z: el.center[2] - el.size[2] / 2, w: el.size[0], d: el.size[2] };
}

export type StoreyGroups =
  | {
      ok: true;
      /** one list of mark numbers a storey, the lowest storey first */
      storeys: number[][];
    }
  | { ok: false; reason: 'no_project' | 'no_view' | 'no_frame' };

const FACE_TOLERANCE_M = 0.05;
const FRAME_KINDS: readonly string[] = ['column', 'beam', 'plinth_beam'];

/**
 * Which marks make the merged outline of each storey: the frame members (columns, beams, plinth beams) that stand on the two faces of the building toward the eye,
 * and every frame member that is ringed. The faces come from the column lines of the project against the check's `view.eye`.
 */
export function storeyGroups(run: Pick<CheckRun, 'marks' | 'view'>, project: Pick<Project, 'elements'> | undefined, need: readonly number[]): StoreyGroups {
  if (!project) return { ok: false, reason: 'no_project' };
  if (!run.view) return { ok: false, reason: 'no_view' };
  const columns = project.elements.filter((e) => e.kind === 'column');
  if (columns.length === 0) return { ok: false, reason: 'no_frame' };
  const xs = columns.map((e) => e.center[0]);
  const zs = columns.map((e) => e.center[2]);
  const [xMin, xMax, zMin, zMax] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const faceX = run.view.eye[0] < (xMin + xMax) / 2 ? xMin : xMax;
  const faceZ = run.view.eye[1] < (zMin + zMax) / 2 ? zMin : zMax;
  const byStorey = new Map<number, number[]>();
  for (const m of run.marks) {
    const el = project.elements.find((e) => e.id === m.elementId);
    if (!el || !FRAME_KINDS.includes(el.kind)) continue;
    const onFace = Math.abs(el.center[0] - faceX) <= FACE_TOLERANCE_M || Math.abs(el.center[2] - faceZ) <= FACE_TOLERANCE_M;
    if (!onFace && !need.includes(m.n)) continue;
    const list = byStorey.get(el.storey) ?? [];
    list.push(m.n);
    byStorey.set(el.storey, list);
  }
  if (byStorey.size === 0) return { ok: false, reason: 'no_frame' };
  return { ok: true, storeys: [...byStorey.entries()].sort((a, b) => a[0] - b[0]).map(([, list]) => list) };
}
