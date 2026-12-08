import type { BuildingElement, Vec3 } from '../types.js';

/**
 * The solid pieces each element is drawn from, as plain boxes and rods. Keeping this free of
 * three.js lets the same pieces feed the viewer, the as-built render and the ID pass, and lets
 * tests check them without a GPU.
 */
export type Part =
  | { shape: 'box'; center: Vec3; size: Vec3; role: PartRole }
  | { shape: 'rod'; from: Vec3; to: Vec3; radius: number; role: PartRole };

export type PartRole = 'body' | 'steel' | 'timber' | 'deck' | 'toe';

const box = (center: Vec3, size: Vec3, role: PartRole = 'body'): Part => ({ shape: 'box', center, size, role });
const rod = (from: Vec3, to: Vec3, radius: number, role: PartRole): Part => ({ shape: 'rod', from, to, radius, role });

function steps(length: number, spacing: number): number[] {
  const n = Math.max(1, Math.round(length / spacing));
  return Array.from({ length: n + 1 }, (_, i) => -length / 2 + (length * i) / n);
}

function wallParts(el: BuildingElement): Part[] {
  const [cx, cy, cz] = el.center;
  const [sx, sy, sz] = el.size;
  const hasWindow = String(el.props.Opening ?? '').startsWith('Window');
  if (!hasWindow) return [box(el.center, el.size)];
  const alongX = sx >= sz;
  const length = alongX ? sx : sz;
  const t = alongX ? sz : sx;
  const w = 1.2;
  const sill = 0.9;
  const h = 1.2;
  const bottom = cy - sy / 2;
  const side = (length - w) / 2;
  const piece = (offset: number, len: number, y0: number, y1: number): Part => {
    const c: Vec3 = alongX ? [cx + offset, (y0 + y1) / 2, cz] : [cx, (y0 + y1) / 2, cz + offset];
    const s: Vec3 = alongX ? [len, y1 - y0, t] : [t, y1 - y0, len];
    return box(c, s);
  };
  return [
    piece(-(w + side) / 2, side, bottom, bottom + sy),
    piece((w + side) / 2, side, bottom, bottom + sy),
    piece(0, w, bottom, bottom + sill),
    piece(0, w, bottom + sill + h, bottom + sy),
  ];
}

function starterParts(el: BuildingElement): Part[] {
  const [cx, cy, cz] = el.center;
  const [sx, sy, sz] = el.size;
  const y0 = cy - sy / 2;
  const y1 = cy + sy / 2;
  const out: Part[] = [];
  for (const dx of [-1, 0, 1]) {
    for (const dz of [-1, 0, 1]) {
      if (dx === 0 && dz === 0) continue;
      const x = cx + (dx * sx) / 2;
      const z = cz + (dz * sz) / 2;
      out.push(rod([x, y0, z], [x, y1, z], 0.012, 'steel'));
    }
  }
  return out;
}

function guardrailParts(el: BuildingElement): Part[] {
  const [cx, cy, cz] = el.center;
  const [sx, sy, sz] = el.size;
  const alongX = sx >= sz;
  const length = alongX ? sx : sz;
  const base = cy - sy / 2;
  const at = (o: number, y: number): Vec3 => (alongX ? [cx + o, y, cz] : [cx, y, cz + o]);
  const out: Part[] = [];
  for (const o of steps(length, 1.4)) out.push(rod(at(o, base), at(o, base + 1.05), 0.024, 'steel'));
  for (const y of [base + 1.0, base + 0.55]) out.push(rod(at(-length / 2, y), at(length / 2, y), 0.024, 'steel'));
  out.push(box(at(0, base + 0.075), alongX ? [length, 0.15, 0.025] : [0.025, 0.15, length], 'toe'));
  return out;
}

function scaffoldParts(el: BuildingElement): Part[] {
  const [cx, cy, cz] = el.center;
  const [sx, sy, sz] = el.size;
  // A bay runs along the face it serves: along X on the front and rear, along Z on the sides.
  const alongX = sx >= sz;
  const length = alongX ? sx : sz;
  const width = alongX ? sz : sx;
  const at = (along: number, y: number, across: number): Vec3 => (alongX ? [cx + along, y, cz + across] : [cx + across, y, cz + along]);
  const base = cy - sy / 2;
  const top = cy + sy / 2;
  const inner = -width / 2;
  const outer = width / 2;
  const out: Part[] = [];
  const lifts: number[] = [];
  for (let y = base + 1.8; y < top - 0.3; y += 1.8) lifts.push(y);
  for (const o of steps(length, 1.8)) {
    for (const side of [inner, outer]) out.push(rod(at(o, base, side), at(o, top, side), 0.035, 'timber'));
    for (const y of lifts) out.push(rod(at(o, y, inner - 0.1), at(o, y, outer + 0.1), 0.028, 'timber'));
  }
  const a0 = -length / 2;
  const a1 = length / 2;
  for (const y of lifts) {
    for (const side of [inner, outer]) out.push(rod(at(a0, y, side), at(a1, y, side), 0.03, 'timber'));
    out.push(box(at(0, y + 0.05, 0), alongX ? [length, 0.04, width - 0.1] : [width - 0.1, 0.04, length], 'deck'));
    // Guard rail on the open sides of the platform.
    out.push(rod(at(a0, y + 1.0, outer), at(a1, y + 1.0, outer), 0.022, 'timber'));
    out.push(rod(at(a0, y + 1.0, inner), at(a1, y + 1.0, inner), 0.022, 'timber'));
  }
  out.push(rod(at(a0, base, outer), at(a1, Math.min(top, base + 3.6), outer), 0.026, 'timber'));
  out.push(rod(at(a0, base, inner), at(a1, Math.min(top, base + 3.6), inner), 0.026, 'timber'));
  return out;
}

function propsParts(el: BuildingElement): Part[] {
  const [cx, cy, cz] = el.center;
  const [sx, sy, sz] = el.size;
  const base = cy - sy / 2;
  const top = cy + sy / 2;
  const out: Part[] = [];
  const xs = steps(sx - 0.3, 0.9).map((o) => cx + o);
  const zs = steps(sz - 0.3, 0.9).map((o) => cz + o);
  for (const x of xs) for (const z of zs) out.push(rod([x, base, z], [x, top - 0.1, z], 0.03, 'steel'));
  const mid = base + sy / 2;
  for (const z of zs) out.push(rod([xs[0] ?? cx, mid, z], [xs[xs.length - 1] ?? cx, mid, z], 0.018, 'steel'));
  for (const x of xs) out.push(rod([x, mid + 0.05, zs[0] ?? cz], [x, mid + 0.05, zs[zs.length - 1] ?? cz], 0.018, 'steel'));
  out.push(box([cx, top - 0.05, cz], [sx, 0.1, sz], 'deck'));
  return out;
}

export function partsOf(el: BuildingElement): Part[] {
  switch (el.kind) {
    case 'wall':
      return wallParts(el);
    case 'starter_bars':
      return starterParts(el);
    case 'guardrail':
      return guardrailParts(el);
    case 'scaffold':
      return scaffoldParts(el);
    case 'props':
      return propsParts(el);
    default:
      return [box(el.center, el.size)];
  }
}
