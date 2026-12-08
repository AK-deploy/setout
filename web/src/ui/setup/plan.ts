import type { AnchorPlacement } from '../../../../shared/api';
import { node } from '../../../../shared/frame';
import { gridLetter } from '../../../../shared/types';

/** The three heights of a QR sheet's code centre above the plinth, in metres. */
export const SHEET_HEIGHTS_M = [1.0, 1.3, 1.6] as const;

/** The most sheets a project holds (the stored project allows eight). */
export const MAX_SHEETS = 8;

export type FaceWord = 'front' | 'rear' | 'left' | 'right';

/** The face of the placement, in the words a person says. South looks to the last lettered grid (the front); west looks to grid 1 (the left). */
export const FACE_OF: Record<AnchorPlacement['face'], FaceWord> = { south: 'front', north: 'rear', west: 'left', east: 'right' };

/** The placement's face for each word: FACE_OF the other way round. */
export const PLACEMENT_OF: Record<FaceWord, AnchorPlacement['face']> = { front: 'south', rear: 'north', left: 'west', right: 'east' };

/** The order the four faces are offered in. */
export const FACE_ORDER: readonly FaceWord[] = ['front', 'left', 'right', 'rear'];

/** Press a column: take its sheet off, or put the next sheet on it (front face, 1.3 m). With eight sheets already, a column with none stays as it is. */
export function toggleSheet(anchors: readonly AnchorPlacement[], at: string): AnchorPlacement[] {
  if (anchors.some((a) => a.node === at)) return anchors.filter((a) => a.node !== at);
  if (anchors.length >= MAX_SHEETS) return [...anchors];
  return [...anchors, { node: at, face: 'south', height: 1.3 }];
}

export interface PlanColumn {
  grid: string;
  cx: number;
  cy: number;
  /** The number of the sheet on this column (P1 is 1), when it carries one. */
  sheet?: number;
  /** Which side of the column its sheet's number is written on. */
  labelSide: 'start' | 'end';
}

interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface PlanGeometry {
  width: number;
  height: number;
  /** Pixels to the metre. */
  k: number;
  gridLines: Segment[];
  rules: Segment[];
  ticks: { x: number; y: number }[];
  bubbles: { x: number; y: number; name: string }[];
  bays: { x: number; y: number; text: string; turned: boolean }[];
  columns: PlanColumn[];
}

const LEFT = 96;
const TOP = 78;
const PER_METRE = 45;
/** The width of a column's target: two targets must not overlap. */
const TARGET = 48;

const last = (xs: readonly number[]): number => xs[xs.length - 1] ?? 0;

function narrowest(...grids: (readonly number[])[]): number {
  let least = Number.POSITIVE_INFINITY;
  for (const grid of grids) for (let i = 1; i < grid.length; i++) least = Math.min(least, (grid[i] ?? 0) - (grid[i - 1] ?? 0));
  return least;
}

/**
 * The flat plan of the bays, in pixels: the grid lines with their bubbles, the two dimension rules with a tick at every grid
 * line, the bay figures in whole millimetres, and one column for every grid crossing. The plan is 45 px to the metre when it
 * fits `maxWidth`, else it shrinks to fit, but never so far that two columns' 48 px targets overlap: it is then wider than
 * `maxWidth` and its holder scrolls sideways.
 */
export function planGeometry(gridX: readonly number[], gridZ: readonly number[], sheets: readonly string[], maxWidth = 640): PlanGeometry {
  const xMax = last(gridX);
  const zMax = last(gridZ);
  let k = PER_METRE;
  if (xMax > 0 && LEFT + xMax * PER_METRE + 30 > maxWidth) k = (maxWidth - 126) / xMax;
  const least = narrowest(gridX, gridZ);
  if (Number.isFinite(least) && least > 0) k = Math.max(k, TARGET / least);

  const X = (m: number): number => LEFT + m * k;
  const Y = (m: number): number => TOP + m * k;
  const mm = (a: number, b: number): string => String(Math.round((b - a) * 1000));

  const gridLines: Segment[] = [
    ...gridX.map((m) => ({ x1: X(m), y1: 27, x2: X(m), y2: Y(zMax) + 22 })),
    ...gridZ.map((m) => ({ x1: 27, y1: Y(m), x2: X(xMax) + 22, y2: Y(m) })),
  ];
  const rules: Segment[] = [
    { x1: X(gridX[0] ?? 0), y1: 52, x2: X(xMax), y2: 52 },
    { x1: 52, y1: Y(gridZ[0] ?? 0), x2: 52, y2: Y(zMax) },
  ];
  const ticks = [...gridX.map((m) => ({ x: X(m), y: 52 })), ...gridZ.map((m) => ({ x: 52, y: Y(m) }))];
  const bubbles = [...gridX.map((m, i) => ({ x: X(m), y: 14, name: String(i + 1) })), ...gridZ.map((m, i) => ({ x: 14, y: Y(m), name: gridLetter(i) }))];
  const bays: PlanGeometry['bays'] = [];
  for (let i = 1; i < gridX.length; i++) bays.push({ x: X(((gridX[i - 1] ?? 0) + (gridX[i] ?? 0)) / 2), y: 46, text: mm(gridX[i - 1] ?? 0, gridX[i] ?? 0), turned: false });
  for (let i = 1; i < gridZ.length; i++) bays.push({ x: 46, y: Y(((gridZ[i - 1] ?? 0) + (gridZ[i] ?? 0)) / 2), text: mm(gridZ[i - 1] ?? 0, gridZ[i] ?? 0), turned: true });

  const columns: PlanColumn[] = [];
  gridZ.forEach((z, iz) =>
    gridX.forEach((x, ix) => {
      const grid = node(ix, iz);
      const at = sheets.indexOf(grid);
      columns.push({ grid, cx: X(x), cy: Y(z), ...(at >= 0 ? { sheet: at + 1 } : {}), labelSide: ix === gridX.length - 1 ? 'end' : 'start' });
    }),
  );

  return { width: X(xMax) + 30, height: Y(zMax) + 30, k, gridLines, rules, ticks, bubbles, bays, columns };
}
