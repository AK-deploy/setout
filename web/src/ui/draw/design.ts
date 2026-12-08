import type { ElementKind, EquipmentKind } from '../../../../shared/types';
import { hullPoints, type Pt } from './picture';

/** The kinds that hide what is behind them. A pad is its outline on the floor and a unit its box: both hide like a column. */
export const SOLID_KINDS = new Set<ElementKind | EquipmentKind>(['column', 'beam', 'slab', 'wall', 'plinth_beam', 'chajja', 'pad', 'unit']);

/** One element's outline as the picture sees it, with its distance from the camera when the check kept it. */
export interface OutlineMark {
  n: number;
  kind: ElementKind | EquipmentKind;
  hull: Pt[];
  depth?: number;
}

export interface DesignLayer {
  n: number;
  /** The outline as the points string of an SVG polygon, in picture pixels. */
  points: string;
  /** Indices of the layers drawn after this one (nearer) that are solid and hide it. */
  hiddenBy: number[];
}

export type DesignDrawing = { ok: true; layers: DesignLayer[] } | { ok: false; reason: 'no_depth' };

/** The layers far to near. Without a depth on every mark there is no order, and nothing is drawn. */
export function designDrawing(marks: readonly OutlineMark[], imgW: number, imgH: number): DesignDrawing {
  if (marks.some((m) => typeof m.depth !== 'number' || !Number.isFinite(m.depth))) return { ok: false, reason: 'no_depth' };
  const sorted = [...marks].sort((a, b) => (b.depth as number) - (a.depth as number) || a.n - b.n);
  const layers = sorted.map((m, i) => ({
    n: m.n,
    points: hullPoints(m.hull, imgW, imgH),
    hiddenBy: sorted.flatMap((o, j) => (j > i && SOLID_KINDS.has(o.kind) ? [j] : [])),
  }));
  return { ok: true, layers };
}
