import { MAX_MARKS } from '../api.js';
import type { Box } from '../findings.js';
import { PRIORITY } from '../severity.js';
import type { BuildingElement, ElementKind } from '../types.js';
import type { Seen } from './visible.js';

export interface ChosenMark {
  n: number;
  element: BuildingElement;
  box: Box;
  area: number;
  /** A point on the element, fractions of the picture. */
  at: [number, number];
  /** The element's design outline as the camera sees it: a convex polygon in fractions of the picture. */
  hull: [number, number][];
}

/** What a check should look at. A site engineer rarely wants "everything in view". */
export interface Scope {
  id: string;
  label: string;
  kinds: readonly ElementKind[];
}

export const SCOPES: readonly Scope[] = [
  { id: 'auto', label: 'Everything in view', kinds: ['guardrail', 'column', 'beam', 'slab', 'starter_bars', 'props', 'scaffold', 'plinth_beam', 'chajja', 'wall'] },
  { id: 'structure', label: 'Structure', kinds: ['column', 'beam', 'slab', 'plinth_beam', 'starter_bars', 'chajja'] },
  { id: 'safety', label: 'Safety and temporary works', kinds: ['guardrail', 'scaffold', 'props', 'slab'] },
  { id: 'masonry', label: 'Brickwork and chajjas', kinds: ['wall', 'chajja'] },
];

/** An element must cover at least this share of the picture to be judged at all. */
export const MIN_AREA = 0.00012;

/**
 * An element is judged only when at least this share of it can be seen. A rail seen through a
 * row of props, or a wall glimpsed through a window, has its outline full of other things, and
 * any answer about it is a guess. It is left for a viewpoint that shows it.
 */
export const MIN_VISIBLE = 0.3;

export interface Chosen {
  marks: Omit<ChosenMark, 'hull'>[];
  /** Elements in view and in scope that did not fit, the smallest ones. */
  leftOut: number;
  /** Elements in scope that are in view but mostly hidden behind others from here. */
  hidden: number;
}

/**
 * Number every element in view that the scope covers: the kinds that matter most first, left
 * to right within a kind. Each is judged on its own close-up, so a check can take many; beyond
 * `max` the smallest are left out.
 */
export function chooseMarks(elements: BuildingElement[], seen: ReadonlyMap<number, Seen>, scope: Scope, storey: number | 'all' = 'all', max: number = MAX_MARKS): Chosen {
  let candidates: { element: BuildingElement; seen: Seen }[] = [];
  let hidden = 0;
  elements.forEach((element, i) => {
    const s = seen.get(i + 1);
    if (!s || s.area < MIN_AREA) return;
    if (!scope.kinds.includes(element.kind)) return;
    if (storey !== 'all' && element.storey !== storey) return;
    if (s.whole !== undefined && s.whole > 0 && s.pixels / s.whole < MIN_VISIBLE) {
      hidden++;
      return;
    }
    candidates.push({ element, seen: s });
  });
  const leftOut = Math.max(0, candidates.length - max);
  if (leftOut > 0) {
    candidates = candidates.sort((a, b) => b.seen.area - a.seen.area || a.element.id.localeCompare(b.element.id)).slice(0, max);
  }
  candidates.sort(
    (a, b) => PRIORITY[a.element.kind] - PRIORITY[b.element.kind] || a.seen.at[0] - b.seen.at[0] || a.seen.at[1] - b.seen.at[1] || a.element.id.localeCompare(b.element.id),
  );
  return { marks: candidates.map((c, i) => ({ n: i + 1, element: c.element, box: c.seen.box, area: c.seen.area, at: c.seen.at })), leftOut, hidden };
}

/** Convex hull of 2D points (monotone chain), counter-clockwise, without the repeated end point. */
export function convexHull(points: [number, number][]): [number, number][] {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (pts.length < 3) return pts;
  const cross = (o: [number, number], a: [number, number], b: [number, number]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const build = (list: [number, number][]) => {
    const hull: [number, number][] = [];
    for (const p of list) {
      while (hull.length >= 2 && cross(hull[hull.length - 2] as [number, number], hull[hull.length - 1] as [number, number], p) <= 0) hull.pop();
      hull.push(p);
    }
    hull.pop();
    return hull;
  };
  return [...build(pts), ...build([...pts].reverse())];
}
