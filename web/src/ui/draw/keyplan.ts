/** The key plan: the grid of the building with one element in red pen. Pure geometry, in pixels of the drawing; the grid and the element are in metres. */

/** One grid line: its name ("1", "B") and where it stands, in metres from the first line. */
export interface GridLine {
  name: string;
  at: number;
}

/** The footprint of an element on plan, in metres: the low corner and the extents. */
export interface PlanMark {
  x: number;
  z: number;
  w: number;
  d: number;
}

/** Where the camera stood: the plan position (x, z in metres), a unit direction it looked along, and the sheet's id. */
export interface PlanViewpoint {
  at: [number, number];
  towards: [number, number];
  label: string;
}

export interface KeyPlanLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface KeyPlanBubble {
  cx: number;
  cy: number;
  r: number;
  name: string;
}

export interface KeyPlanArrow {
  /** The triangle: tip, then the two corners of the base. */
  points: [[number, number], [number, number], [number, number]];
  label: { text: string; x: number; y: number; anchor: 'start' | 'middle' | 'end' };
}

export interface KeyPlanGeometry {
  width: number;
  height: number;
  small: boolean;
  lines: KeyPlanLine[];
  bubbles: KeyPlanBubble[];
  /** A column mark at every grid crossing (4 by 5 px, centred on the crossing). */
  cols: { x: number; y: number; w: number; h: number }[];
  /** The element; absent when none is given (a job's thumbnail is the bare grid). `bay` is a footprint of a metre or more each way. */
  mark?: { x: number; y: number; w: number; h: number; bay: boolean };
  arrow?: KeyPlanArrow;
}

export const BUBBLE_R = 11;
export const ARROW_LENGTH = 14;
export const ARROW_WIDTH = 10;
/** The frame the viewpoint is held to: this far outside the grid rectangle, and this much more on a side that carries bubbles. */
export const VIEW_FRAME = 14;
export const VIEW_BUBBLE_SIDE = 22;
/** The label's measure: the key plan's 16 px lettering face, a figure about this wide, with this much above and below the baseline. */
const LABEL_CHAR = 10;
const LABEL_ASCENT = 12;
const LABEL_DESCENT = 4;
const LABEL_GAP = 4;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/**
 * The geometry of the key plan.
 * x runs along the numbered grids to the right, z along the lettered grids downward, so the front (the highest letter) is at the bottom.
 * `size` is the width of the drawing: under 80 it is the row size (no bubbles, no arrow, thin lines), otherwise the full size.
 * The viewpoint is drawn only at full size and only when given; with `towards` of [0, 0] there is no arrow.
 */
export function keyPlan(gridX: readonly GridLine[], gridZ: readonly GridLine[], mark: PlanMark | undefined, size = 150, viewpoint?: PlanViewpoint): KeyPlanGeometry {
  if (gridX.length === 0 || gridZ.length === 0) throw new RangeError('keyPlan: a grid needs at least one line in each direction');
  const xMax = Math.max(...gridX.map((g) => g.at));
  const zMax = Math.max(...gridZ.map((g) => g.at));
  if (!(xMax > 0) || !(zMax > 0)) throw new RangeError('keyPlan: the grid has no extent');

  const small = size < 80;
  const L = small ? 5 : 2 * BUBBLE_R + 9;
  const T = L;
  const pad = small ? 5 : BUBBLE_R + 2;
  const k = (size - L - pad) / xMax;
  const X = (m: number): number => L + m * k;
  const Y = (m: number): number => T + m * k;
  const R = X(xMax);
  const B = Y(zMax);
  const lineStart = 2 * BUBBLE_R + 1;
  const over = small ? 0 : 6;

  const lines: KeyPlanLine[] = [
    ...gridX.map((g) => ({ x1: X(g.at), y1: small ? T : lineStart, x2: X(g.at), y2: B + over })),
    ...gridZ.map((g) => ({ x1: small ? L : lineStart, y1: Y(g.at), x2: R + over, y2: Y(g.at) })),
  ];
  const bubbles: KeyPlanBubble[] = small
    ? []
    : [
        ...gridX.map((g) => ({ cx: X(g.at), cy: BUBBLE_R + 1, r: BUBBLE_R, name: g.name })),
        ...gridZ.map((g) => ({ cx: BUBBLE_R + 1, cy: Y(g.at), r: BUBBLE_R, name: g.name })),
      ];

  const cols = gridX.flatMap((gx) => gridZ.map((gz) => ({ x: X(gx.at) - 2, y: Y(gz.at) - 2.5, w: 4, h: 5 })));

  const min = small ? 10 : 12;
  let markRect: { x: number; y: number; w: number; h: number; bay: boolean } | undefined;
  if (mark) {
    const mw = Math.max(min, mark.w * k);
    const mh = Math.max(mark.w < 1 && mark.d < 1 ? min : small ? 10 : 6, mark.d * k);
    markRect = { x: X(mark.x + mark.w / 2) - mw / 2, y: Y(mark.z + mark.d / 2) - mh / 2, w: mw, h: mh, bay: mark.w >= 1 && mark.d >= 1 };
  }

  const baseW = Math.ceil(size);
  const baseH = T + zMax * k + pad;

  const dirLen = viewpoint ? Math.hypot(viewpoint.towards[0], viewpoint.towards[1]) : 0;
  if (small || !viewpoint || !(dirLen > 0)) {
    return { width: baseW, height: Math.ceil(baseH), small, lines, bubbles, cols, ...(markRect ? { mark: markRect } : {}) };
  }

  // the viewpoint: the camera's plan position held to a frame outside the grid
  const dx = viewpoint.towards[0] / dirLen;
  const dy = viewpoint.towards[1] / dirLen;
  const px = X(viewpoint.at[0]);
  const py = Y(viewpoint.at[1]);
  const fx0 = L - VIEW_FRAME - VIEW_BUBBLE_SIDE;
  const fy0 = T - VIEW_FRAME - VIEW_BUBBLE_SIDE;
  const fx1 = R + VIEW_FRAME;
  const fy1 = B + VIEW_FRAME;
  let cx = clamp(px, fx0, fx1);
  let cy = clamp(py, fy0, fy1);
  const outside = px < L || px > R || py < T || py > B;
  if (outside && cx > fx0 && cx < fx1 && cy > fy0 && cy < fy1) {
    // between the grid and the frame: stand on the frame, on the side it is further out on
    const ox = Math.max(L - px, px - R, 0);
    const oy = Math.max(T - py, py - B, 0);
    if (ox >= oy) cx = px < L ? fx0 : fx1;
    else cy = py < T ? fy0 : fy1;
  }

  const half = ARROW_LENGTH / 2;
  const wing = ARROW_WIDTH / 2;
  const points: KeyPlanArrow['points'] = [
    [cx + dx * half, cy + dy * half],
    [cx - dx * half - dy * wing, cy - dy * half + dx * wing],
    [cx - dx * half + dy * wing, cy - dy * half - dx * wing],
  ];

  // the label, on the side away from the grid
  const text = viewpoint.label;
  const lw = text.length * LABEL_CHAR;
  const reach = half + LABEL_GAP;
  let label: KeyPlanArrow['label'];
  if (cy > B || (cy >= T && cx >= L && cx <= R)) label = { text, x: cx, y: cy + reach + LABEL_ASCENT, anchor: 'middle' };
  else if (cy < T) label = { text, x: cx, y: cy - reach - LABEL_DESCENT, anchor: 'middle' };
  else if (cx > R) label = { text, x: cx + reach, y: cy + 5.5, anchor: 'start' };
  else label = { text, x: cx - reach, y: cy + 5.5, anchor: 'end' };
  const lx0 = label.anchor === 'middle' ? label.x - lw / 2 : label.anchor === 'start' ? label.x : label.x - lw;

  const minX = Math.min(...points.map((p) => p[0]), lx0);
  const maxX = Math.max(...points.map((p) => p[0]), lx0 + lw);
  const minY = Math.min(...points.map((p) => p[1]), label.y - LABEL_ASCENT);
  const maxY = Math.max(...points.map((p) => p[1]), label.y + LABEL_DESCENT);

  // the drawing moves right or down to make room on the left or the top, and grows to hold the arrow and its label
  const offX = Math.max(cx < L ? VIEW_BUBBLE_SIDE : 0, Math.ceil(-minX));
  const offY = Math.max(cy < T ? VIEW_BUBBLE_SIDE : 0, Math.ceil(-minY));
  const move = (x: number, y: number): [number, number] => [x + offX, y + offY];

  return {
    width: Math.ceil(Math.max(size, maxX + 1)) + offX,
    height: Math.ceil(Math.max(baseH, maxY + 1)) + offY,
    small,
    lines: lines.map((l) => ({ x1: l.x1 + offX, y1: l.y1 + offY, x2: l.x2 + offX, y2: l.y2 + offY })),
    bubbles: bubbles.map((b) => ({ ...b, cx: b.cx + offX, cy: b.cy + offY })),
    cols: cols.map((c) => ({ ...c, x: c.x + offX, y: c.y + offY })),
    ...(markRect ? { mark: { ...markRect, x: markRect.x + offX, y: markRect.y + offY } } : {}),
    arrow: {
      points: points.map((p) => move(p[0], p[1])) as KeyPlanArrow['points'],
      label: { ...label, x: label.x + offX, y: label.y + offY },
    },
  };
}
