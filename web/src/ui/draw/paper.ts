import type { BuildingElement, ElementKind } from '../../../../shared/types';
import { projectPoint, type ViewCamera } from './camera';

/**
 * The building as ink lines on paper, seen from a camera: each element's faces that turn to the eye, drawn far to near
 * so that nearer members hide farther ones. Pure; the drawing of the shapes is `PaperDrawing`.
 */

type P3 = [number, number, number];
type Pt = [number, number];

export interface PaperShape {
  id: string;
  kind: ElementKind;
  /** Quadrilaterals in picture pixels. */
  faces: Pt[][];
  /** Line pieces in picture pixels. */
  lines: [Pt, Pt][];
}

const NEAR = 0.05;
/** Half the gap between the two bars of a starter-bar shape, in picture pixels. */
const BAR_GAP = 3;

/** The point in picture pixels, or nothing when it is at or behind the near limit. */
function at(camera: ViewCamera, p: P3): Pt | undefined {
  const [u, v, z] = projectPoint(camera, p);
  return z > NEAR ? [u, v] : undefined;
}

function boxFaces(e: BuildingElement, eye: P3): P3[][] {
  const [cx, cy, cz] = e.center;
  const [sx, sy, sz] = e.size;
  const x0 = cx - sx / 2;
  const x1 = cx + sx / 2;
  const y0 = cy - sy / 2;
  const y1 = cy + sy / 2;
  const z0 = cz - sz / 2;
  const z1 = cz + sz / 2;
  const side = (v: number, lo: number, hi: number): number | undefined => (v < lo ? lo : v > hi ? hi : undefined);
  const xf = side(eye[0], x0, x1);
  const yf = side(eye[1], y0, y1);
  const zf = side(eye[2], z0, z1);
  const quads: P3[][] = [];
  if (xf !== undefined) quads.push([[xf, y0, z0], [xf, y0, z1], [xf, y1, z1], [xf, y1, z0]]);
  if (yf !== undefined) quads.push([[x0, yf, z0], [x1, yf, z0], [x1, yf, z1], [x0, yf, z1]]);
  if (zf !== undefined) quads.push([[x0, y0, zf], [x1, y0, zf], [x1, y1, zf], [x0, y1, zf]]);
  return quads;
}

/** The shapes of the elements in the order they are drawn (first drawn first). */
export function paperShapes(elements: readonly BuildingElement[], levels: readonly number[], camera: ViewCamera): PaperShape[] {
  const eye = camera.eye;
  const eyeStorey = levels.filter((l) => l <= eye[1]).length - 1;
  const kept = elements
    .filter((e) => e.kind !== 'props' && e.kind !== 'scaffold')
    .map((e) => ({ e, dist: Math.hypot(e.center[0] - eye[0], e.center[1] - eye[1], e.center[2] - eye[2]) }));
  kept.sort((a, b) => {
    const da = Math.abs(a.e.storey - eyeStorey);
    const db = Math.abs(b.e.storey - eyeStorey);
    if (da !== db) return db - da;
    if (a.e.storey !== b.e.storey) return a.e.storey - b.e.storey;
    const sa = a.e.kind === 'slab' ? 0 : 1;
    const sb = b.e.kind === 'slab' ? 0 : 1;
    if (sa !== sb) return sa - sb;
    return b.dist - a.dist;
  });
  const out: PaperShape[] = [];
  for (const { e } of kept) {
    const [cx, cy, cz] = e.center;
    const [sx, sy, sz] = e.size;
    if (e.kind === 'starter_bars') {
      const a = at(camera, [cx, cy - sy / 2, cz]);
      const b = at(camera, [cx, cy + sy / 2, cz]);
      if (!a || !b) continue;
      out.push({
        id: e.id,
        kind: e.kind,
        faces: [],
        lines: [
          [[a[0] - BAR_GAP, a[1]], [b[0] - BAR_GAP, b[1]]],
          [[a[0] + BAR_GAP, a[1]], [b[0] + BAR_GAP, b[1]]],
        ],
      });
      continue;
    }
    if (e.kind === 'guardrail') {
      const alongX = sx > sz;
      const ends: [P3, P3] = alongX ? [[cx - sx / 2, 0, cz], [cx + sx / 2, 0, cz]] : [[cx, 0, cz - sz / 2], [cx, 0, cz + sz / 2]];
      const lines: [Pt, Pt][] = [];
      for (const y of [cy + sy / 2, cy]) {
        const a = at(camera, [ends[0][0], y, ends[0][2]]);
        const b = at(camera, [ends[1][0], y, ends[1][2]]);
        if (a && b) lines.push([a, b]);
      }
      if (lines.length > 0) out.push({ id: e.id, kind: e.kind, faces: [], lines });
      continue;
    }
    const faces: Pt[][] = [];
    for (const quad of boxFaces(e, eye)) {
      const pts = quad.map((p) => at(camera, p));
      if (pts.every((p): p is Pt => p !== undefined)) faces.push(pts);
    }
    if (faces.length > 0) out.push({ id: e.id, kind: e.kind, faces, lines: [] });
  }
  return out;
}
