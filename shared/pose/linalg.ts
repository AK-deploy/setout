/** Small dense linear algebra for the pose solver. Row-major arrays, no dependencies. */

export type Mat3 = [number, number, number, number, number, number, number, number, number];
export type V3 = [number, number, number];

export const I3: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];

export function mul3(a: Mat3, b: Mat3): Mat3 {
  const o = [0, 0, 0, 0, 0, 0, 0, 0, 0] as Mat3;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      o[r * 3 + c] = (a[r * 3] as number) * (b[c] as number) + (a[r * 3 + 1] as number) * (b[3 + c] as number) + (a[r * 3 + 2] as number) * (b[6 + c] as number);
    }
  }
  return o;
}

export function mulVec(a: Mat3, v: V3): V3 {
  return [a[0] * v[0] + a[1] * v[1] + a[2] * v[2], a[3] * v[0] + a[4] * v[1] + a[5] * v[2], a[6] * v[0] + a[7] * v[1] + a[8] * v[2]];
}

export function transpose3(a: Mat3): Mat3 {
  return [a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]];
}

export function det3(a: Mat3): number {
  return a[0] * (a[4] * a[8] - a[5] * a[7]) - a[1] * (a[3] * a[8] - a[5] * a[6]) + a[2] * (a[3] * a[7] - a[4] * a[6]);
}

export function inv3(a: Mat3): Mat3 | undefined {
  const d = det3(a);
  if (Math.abs(d) < 1e-14) return undefined;
  const s = 1 / d;
  return [
    (a[4] * a[8] - a[5] * a[7]) * s,
    (a[2] * a[7] - a[1] * a[8]) * s,
    (a[1] * a[5] - a[2] * a[4]) * s,
    (a[5] * a[6] - a[3] * a[8]) * s,
    (a[0] * a[8] - a[2] * a[6]) * s,
    (a[2] * a[3] - a[0] * a[5]) * s,
    (a[3] * a[7] - a[4] * a[6]) * s,
    (a[1] * a[6] - a[0] * a[7]) * s,
    (a[0] * a[4] - a[1] * a[3]) * s,
  ];
}

export function cross(a: V3, b: V3): V3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export function dot(a: V3, b: V3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function norm(a: V3): number {
  return Math.hypot(a[0], a[1], a[2]);
}

/** Solve A x = b for a small square system by Gaussian elimination with partial pivoting. */
export function solve(a: number[][], b: number[]): number[] | undefined {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i] as number]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs((m[r] as number[])[col] as number) > Math.abs((m[pivot] as number[])[col] as number)) pivot = r;
    }
    const p = m[pivot] as number[];
    if (Math.abs(p[col] as number) < 1e-12) return undefined;
    m[pivot] = m[col] as number[];
    m[col] = p;
    for (let r = col + 1; r < n; r++) {
      const row = m[r] as number[];
      const f = (row[col] as number) / (p[col] as number);
      if (f === 0) continue;
      for (let c = col; c <= n; c++) row[c] = (row[c] as number) - f * (p[c] as number);
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    const row = m[r] as number[];
    let s = row[n] as number;
    for (let c = r + 1; c < n; c++) s -= (row[c] as number) * (x[c] as number);
    x[r] = s / (row[r] as number);
  }
  return x;
}

/** The rotation nearest to a 3×3 matrix, by Newton's iteration for the polar decomposition. */
export function nearestRotation(m: Mat3): Mat3 {
  let r = m;
  for (let i = 0; i < 30; i++) {
    const inv = inv3(r);
    if (!inv) break;
    const it = transpose3(inv);
    const next = r.map((v, k) => 0.5 * (v + (it[k] as number))) as Mat3;
    let delta = 0;
    for (let k = 0; k < 9; k++) delta += Math.abs((next[k] as number) - (r[k] as number));
    r = next;
    if (delta < 1e-12) break;
  }
  return r;
}

/** Rotation matrix for a rotation vector (axis times angle). */
export function rodrigues(w: V3): Mat3 {
  const theta = norm(w);
  if (theta < 1e-12) return [1, -w[2], w[1], w[2], 1, -w[0], -w[1], w[0], 1];
  const [x, y, z] = [w[0] / theta, w[1] / theta, w[2] / theta];
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  const t = 1 - c;
  return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c];
}

/** Angle in radians between two rotations. */
export function rotationAngle(a: Mat3, b: Mat3): number {
  const r = mul3(transpose3(a), b);
  const trace = r[0] + r[4] + r[8];
  return Math.acos(Math.min(1, Math.max(-1, (trace - 1) / 2)));
}
