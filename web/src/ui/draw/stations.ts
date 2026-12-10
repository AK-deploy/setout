/** The setting-out plan of the virtual site: the block to scale, the stations pulled to one ring, the view cone and the sight line of each. Pure geometry, in pixels of the drawing; the grid and the stations are in metres. */
import type { GridLine, KeyPlanBubble, KeyPlanLine } from './keyplan';

/** One station: where a person stands and where they look, on plan (x, z in metres). */
export interface StationIn {
  id: string;
  /** where a person stands, on plan: x, z in metres */
  eye: [number, number];
  /** where they look, on plan */
  target: [number, number];
}

export interface StationOut {
  id: string;
  x: number;
  y: number;
  /** which side of the triangle its letter stands on: -1 left, 1 right */
  side: -1 | 1;
  /** the two corners of the block the station sees furthest apart */
  cone: [[number, number], [number, number]];
  /** where its sight first meets the block; absent when the sight does not meet it */
  aim?: [number, number];
}

export interface StationPlanGeometry {
  width: number;
  height: number;
  scale: number;
  block: { x: number; y: number; w: number; h: number };
  ring: { cx: number; cy: number; rx: number; ry: number };
  lines: KeyPlanLine[];
  bubbles: KeyPlanBubble[];
  cols: { x: number; y: number; w: number; h: number }[];
  stations: StationOut[];
  bar: { x: number; y: number; w: number };
}

export const PW = 328;
export const PH = 244;
export const CX = 164;
export const CY = 118;
export const RX = 128;
export const RZ = 100;
/** The least distance, in degrees round the block, between two stations. */
export const MIN_SEP_DEG = 40;

const r1 = (v: number): number => Math.round(v * 10) / 10;

/**
 * The bearings moved apart, in the order they were given. Bearings that stand closer than `minSep` become one block
 * that is spread evenly about the mean of its members' own bearings; blocks that then touch are joined again.
 */
export function spreadBearings(deg: readonly number[], minSep: number = MIN_SEP_DEG): number[] {
  const n = deg.length;
  if (n === 0) return [];
  const sep = n * minSep > 360 ? 360 / n : minSep;
  const order = deg.map((_, i) => i).sort((a, b) => deg[a]! - deg[b]!);
  let blocks: { members: number[]; mean: number }[] = order.map((i) => ({ members: [i], mean: deg[i]! }));
  const first = (b: { members: number[]; mean: number }): number => b.mean - ((b.members.length - 1) / 2) * sep;
  const last = (b: { members: number[]; mean: number }): number => b.mean + ((b.members.length - 1) / 2) * sep;
  let joined = true;
  while (joined) {
    joined = false;
    for (let i = 0; i + 1 < blocks.length; i++) {
      const a = blocks[i]!;
      const b = blocks[i + 1]!;
      if (first(b) - last(a) < sep - 1e-9) {
        const members = [...a.members, ...b.members];
        const mean = members.reduce((s, m) => s + deg[m]!, 0) / members.length;
        blocks = [...blocks.slice(0, i), { members, mean }, ...blocks.slice(i + 2)];
        joined = true;
        break;
      }
    }
  }
  const out = new Array<number>(n).fill(0);
  for (const b of blocks) b.members.forEach((m, k) => { out[m] = b.mean + (k - (b.members.length - 1) / 2) * sep; });
  return out;
}

/** Where the ray from `eye` towards `target` first enters the rectangle [0, xMax] by [0, zMax], in metres; undefined when it does not. */
function enters(eye: readonly [number, number], target: readonly [number, number], xMax: number, zMax: number): [number, number] | undefined {
  const d = [target[0] - eye[0], target[1] - eye[1]] as const;
  const hi = [xMax, zMax] as const;
  let t0 = 0;
  let t1 = Infinity;
  let tIn = -Infinity;
  for (const k of [0, 1] as const) {
    if (d[k] === 0) {
      if (eye[k] < 0 || eye[k] > hi[k]) return undefined;
      continue;
    }
    const a = (0 - eye[k]) / d[k];
    const b = (hi[k] - eye[k]) / d[k];
    const lo = Math.min(a, b);
    const up = Math.max(a, b);
    tIn = Math.max(tIn, lo);
    t1 = Math.min(t1, up);
  }
  if (!Number.isFinite(tIn)) return undefined;
  if (t1 < tIn || tIn <= t0) return undefined;
  return [eye[0] + tIn * d[0], eye[1] + tIn * d[1]];
}

/** The angle brought into (-π, π]. */
function wrap(a: number): number {
  let v = a;
  while (v <= -Math.PI) v += 2 * Math.PI;
  while (v > Math.PI) v -= 2 * Math.PI;
  return v;
}

/** The setting-out plan: the block at about 40 percent of the width, the stations on one ring in the order they stand round it, kept apart. */
export function stationPlan(gridX: readonly GridLine[], gridZ: readonly GridLine[], stations: readonly StationIn[]): StationPlanGeometry {
  if (gridX.length === 0 || gridZ.length === 0) throw new RangeError('stationPlan: a grid needs at least one line in each direction');
  const xMax = Math.max(...gridX.map((g) => g.at));
  const zMax = Math.max(...gridZ.map((g) => g.at));
  if (!(xMax > 0) || !(zMax > 0)) throw new RangeError('stationPlan: the grid has no extent');

  const scale = Math.ceil(Math.min((0.4 * PW) / xMax, (0.42 * PH) / zMax) * 10) / 10;
  const BW = xMax * scale;
  const BH = zMax * scale;
  const BX = CX - BW / 2;
  const BY = CY - BH / 2;
  const PX = (x: number): number => BX + x * scale;
  const PY = (z: number): number => BY + z * scale;

  const lines: KeyPlanLine[] = [
    ...gridX.map((g) => ({ x1: r1(PX(g.at)), y1: r1(BY - 11), x2: r1(PX(g.at)), y2: r1(BY + BH + 10) })),
    ...gridZ.map((g) => ({ x1: r1(BX - 11), y1: r1(PY(g.at)), x2: r1(BX + BW + 10), y2: r1(PY(g.at)) })),
  ];
  const bubbles: KeyPlanBubble[] = [
    ...gridX.map((g) => ({ cx: r1(PX(g.at)), cy: r1(BY - 20), r: 11, name: g.name })),
    ...gridZ.map((g) => ({ cx: r1(BX - 20), cy: r1(PY(g.at)), r: 11, name: g.name })),
  ];
  const cols = gridX.flatMap((gx) => gridZ.map((gz) => ({ x: r1(PX(gx.at) - 2), y: r1(PY(gz.at) - 2.5), w: 4, h: 5 })));

  const bearings = stations.map((s) => (Math.atan2(s.eye[0] - xMax / 2, s.eye[1] - zMax / 2) * 180) / Math.PI);
  const spread = spreadBearings(bearings);
  const corners: [number, number][] = [[BX, BY], [BX + BW, BY], [BX, BY + BH], [BX + BW, BY + BH]];

  const out: StationOut[] = stations.map((s, i) => {
    const b = (spread[i]! * Math.PI) / 180;
    const x = CX + RX * Math.sin(b);
    const y = CY + RZ * Math.cos(b);
    const toMiddle = Math.atan2(CX - x, CY - y);
    const rel = corners.map(([cx, cy]) => wrap(Math.atan2(cx - x, cy - y) - toMiddle));
    const lo = corners[rel.indexOf(Math.min(...rel))]!;
    const hi = corners[rel.indexOf(Math.max(...rel))]!;
    const hit = enters(s.eye, s.target, xMax, zMax);
    const station: StationOut = {
      id: s.id,
      x: r1(x),
      y: r1(y),
      side: x < CX ? -1 : 1,
      cone: [[r1(lo[0]), r1(lo[1])], [r1(hi[0]), r1(hi[1])]],
    };
    if (hit) station.aim = [r1(PX(hit[0])), r1(PY(hit[1]))];
    return station;
  });

  const w = 5 * scale;
  return {
    width: PW,
    height: PH,
    scale,
    block: { x: r1(BX), y: r1(BY), w: r1(BW), h: r1(BH) },
    ring: { cx: CX, cy: CY, rx: RX, ry: RZ },
    lines,
    bubbles,
    cols,
    stations: out,
    bar: { x: r1(PW - 6 - w - 34), y: 226, w: r1(w) },
  };
}
