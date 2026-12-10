// Where the tag and the leader of the sighted element go. Pure geometry, no DOM: every figure is in
// CSS pixels in one frame of reference (the caller's: the box the leader is drawn in), and the
// widths of the texts are given. A port of the layout code of the design's own script, with one
// change: when no clear route exists the leader is not drawn.

export type Rect4 = [left: number, top: number, right: number, bottom: number];
type Pt = [number, number];

export interface SightInput {
  /** the reticle's centre: the picked element's projected centre */
  at: [number, number];
  /** the top left corner of the schedule entry the leader ends on */
  target: [number, number];
  /** the model's box */
  frame: Rect4;
  /** the grid bubbles: centre and radius (give the radius plus 8) */
  bubbles: { c: [number, number]; r: number }[];
  /** the boxes of the other columns in view, each grown by 3 */
  columns: Rect4[];
  /** the entry lies below the model (a phone); false: beside it (a laptop) */
  below: boolean;
  /** beside only: the x the leader's diagonal may not pass (the entry's left edge less 18) */
  stop?: number;
  /** the width of the mark's text and of the level's text (0 when the element has no level) */
  w1: number;
  w2: number;
}

export interface SightLayout {
  tag: {
    rows: boolean;
    /** where the tag's left middle stands, from the reticle's centre */
    at: [number, number];
    w: number;
    h: number;
  };
  /** the leader's corner points from the reticle to the target; absent when no clear route exists */
  route?: [number, number][];
}

/** The tag's size: 12 px of paper either side of each figure. */
export function tagSize(rows: boolean, w1: number, w2: number): [number, number] {
  if (w2 === 0) return [24 + w1, 32];
  if (!rows) return [66 + w1 + w2, 32];
  return [24 + Math.max(w1, 20 + w2), 64];
}

function segHitsCircle(a: Pt, b: Pt, c: Pt, rad: number): boolean {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  let t = l2 ? ((c[0] - a[0]) * dx + (c[1] - a[1]) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(a[0] + t * dx - c[0], a[1] + t * dy - c[1]) < rad;
}

function segHitsRect(a: Pt, b: Pt, r: Rect4): boolean {
  const n = Math.max(24, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = a[0] + (b[0] - a[0]) * t;
    const y = a[1] + (b[1] - a[1]) * t;
    if (x > r[0] && x < r[2] && y > r[1] && y < r[3]) return true;
  }
  return false;
}

interface Obstacles {
  circles: { c: Pt; r: number }[];
  rects: Rect4[];
  columns: Rect4[];
  useCols: boolean;
}

function pathHits(pts: readonly Pt[], o: Obstacles): boolean {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    for (const c of o.circles) if (segHitsCircle(a, b, c.c, c.r)) return true;
    for (const r of o.rects) if (segHitsRect(a, b, r)) return true;
    // a straight run never lies along another column
    if (o.useCols && (Math.abs(a[0] - b[0]) < 1 || Math.abs(a[1] - b[1]) < 1)) {
      for (const r of o.columns) if (segHitsRect(a, b, r)) return true;
    }
  }
  return false;
}

function routeFor1(input: SightInput, o: Obstacles): Pt[] | undefined {
  const s = input.at;
  const T = input.target;
  const M = input.frame;
  let best: Pt[] | undefined;
  const pref = T[0] >= s[0] ? 1 : -1;
  if (input.below) {
    const lane = (M[3] + T[1]) / 2;
    // out of the reticle's open centre at 45 degrees (or straight down), then down a clear lane,
    // along the gutter under the model, onto the corner
    for (let L = -13; L <= 260 && !best; L += 4) {
      for (const dr of [pref, -pref]) {
        if (best) break;
        if (L < 0 && dr !== pref) continue;
        const a: Pt = L < 0 ? [s[0], s[1] + 31] : [s[0] + dr * 13, s[1] + 13];
        const b: Pt = L < 0 ? a : [a[0] + dr * L, a[1] + L];
        if (b[0] < M[0] + 10 || b[0] > M[2] - 10 || b[1] > lane - 6) continue;
        const p: Pt[] = [s, a, b, [b[0], lane], [T[0], lane], T];
        if (!pathHits(p, o)) best = p;
      }
    }
  } else {
    // the lane runs just under the rule beneath the project name
    const lane2 = T[1] - 12;
    const stop = input.stop;
    if (stop === undefined) return undefined;
    for (let L = 28; L <= 400 && !best; L += 4) {
      const a1: Pt = [s[0] + 13, s[1] - 13];
      const b1: Pt = [a1[0] + L, a1[1] - L];
      if (b1[1] < lane2 || b1[0] > stop) break;
      const p1: Pt[] = [s, a1, b1, [b1[0], lane2], [T[0], lane2], T];
      if (!pathHits(p1, o)) best = p1;
    }
    if (!best) {
      // the diagonal would overshoot: rise by the lane's height, then go up the clear side
      const a2: Pt = [s[0] + 13, s[1] - 13];
      const bx = Math.min(stop, a2[0] + (a2[1] - lane2));
      const p2: Pt[] = [s, a2, [bx, a2[1] - (bx - a2[0])], [bx, lane2], [T[0], lane2], T];
      if (!pathHits(p2, o)) best = p2;
    }
  }
  return best;
}

/**
 * How much of each bubble's clearance (its radius plus 8) the second search gives up: the leader may then pass between two
 * bubbles that stand shoulder to shoulder, 3 px clear of each. The model is broken under the leader, so it stays legible.
 */
export const LANE_SQUEEZE = 5;

/** A clear route, the other columns counted first and then not; undefined when neither finds one. `squeeze` takes that much from every bubble's clearance. */
function routeFor(input: SightInput, rects: Rect4[], squeeze = 0): Pt[] | undefined {
  const circles = squeeze === 0 ? input.bubbles : input.bubbles.map((b) => ({ c: b.c, r: b.r - squeeze }));
  const o: Obstacles = { circles, rects, columns: input.columns, useCols: true };
  const r = routeFor1(input, o);
  if (r) return r;
  return routeFor1(input, { ...o, useCols: false });
}

type TagAt = { rows: boolean; at: [number, number]; w: number; h: number };

/** The tag first where it is clear, the leader round it; no route is a layout without a leader. */
export function sightLayout(input: SightInput): SightLayout {
  const { at: s, frame: M, bubbles, w1, w2 } = input;
  const inner: Rect4 = [M[0] + 4, M[1] + 4, M[2] - 4, M[3] - 4];
  const modes = w2 > 0 ? [false, true] : [false];
  let soft: TagAt | undefined;

  // One row of the tag, then two; the first place with a lane for the leader wins.
  const search = (squeeze: number): { chosen: TagAt; route: Pt[] } | undefined => {
    for (const rows of modes) {
      const [W, H] = tagSize(rows, w1, w2);
      const cands: Pt[] = [
        [22, -22 - H],
        [-22 - W, -22 - H],
        [22, 22],
        [-22 - W, 22],
        [26, -H / 2],
        [-26 - W, -H / 2],
        [22, -64 - H],
        [-22 - W, -64 - H],
        [22, 64],
        [-22 - W, 64],
        [64, -H / 2],
        [-64 - W, -H / 2],
      ];
      for (const [dx, dy] of cands) {
        const x = s[0] + dx;
        const y = s[1] + dy;
        const r: Rect4 = [x, y, x + W, y + H];
        if (r[0] < inner[0] || r[2] > inner[2] || r[1] < inner[1] || r[3] > inner[3]) continue;
        const onBubble = bubbles.some(
          (c) => c.c[0] > r[0] - c.r && c.c[0] < r[2] + c.r && c.c[1] > r[1] - c.r && c.c[1] < r[3] + c.r,
        );
        if (onBubble) continue;
        const rt = routeFor(input, [[r[0] - 5, r[1] - 5, r[2] + 5, r[3] + 5]], squeeze);
        const here: TagAt = { rows, at: [dx, dy + H / 2], w: W, h: H };
        if (rt) return { chosen: here, route: rt };
        soft ??= here;
      }
    }
    return undefined;
  };

  // Every place is tried with the full clearance round the bubbles first; only when none has a lane is the clearance squeezed.
  const found = search(0) ?? search(LANE_SQUEEZE);
  if (found) return { tag: found.chosen, route: found.route };

  let chosen: TagAt;
  if (soft) chosen = soft;
  else {
    const rows = w2 > 0;
    const [W, H] = tagSize(rows, w1, w2);
    chosen = { rows, at: [22, -40], w: W, h: H };
  }
  // the leader may not cross the tag either: the tag's own box is kept clear in this case too
  const tx = s[0] + chosen.at[0];
  const ty = s[1] + chosen.at[1] - chosen.h / 2;
  const route = routeFor(input, [[tx - 5, ty - 5, tx + chosen.w + 5, ty + chosen.h + 5]], LANE_SQUEEZE);
  return route ? { tag: chosen, route } : { tag: chosen };
}

/**
 * The route without its first `skip` px, measured along it: the line of the paper casing that
 * breaks the model under the leader, begun clear of the reticle. A route shorter than `skip`
 * comes back with one point (nothing is drawn). The route given is not changed.
 */
export function leaderCasing(route: readonly [number, number][], skip = 34): [number, number][] {
  const rest: [number, number][] = route.map((p): [number, number] => [p[0], p[1]]);
  let left = skip;
  while (rest.length > 1) {
    const a = rest[0]!;
    const b = rest[1]!;
    const sl = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (sl > left) {
      rest[0] = [a[0] + ((b[0] - a[0]) * left) / sl, a[1] + ((b[1] - a[1]) * left) / sl];
      break;
    }
    left -= sl;
    rest.shift();
  }
  return rest;
}
