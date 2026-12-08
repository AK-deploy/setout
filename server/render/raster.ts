import type { Mat3, V3 } from '../../shared/pose/linalg.js';

/**
 * A small software rasteriser: z-buffered triangles seen through a pinhole camera. It exists so
 * the server can do, without a GPU, what the browser does with WebGL for a check: draw the
 * design from the photo's camera and find which element is at each pixel.
 *
 * Conventions match the pose solver (`shared/pose/pose.ts`). The camera frame is x right, y
 * down, z forwards. A point of the world lands in the camera at X_cam = r · X_world + t, and in
 * the picture at (cx + f·x/z, cy + f·y/z), in pixels from the top-left corner. Pixel (i, j)
 * covers the square from (i, j) to (i + 1, j + 1); it is drawn when its centre is inside.
 */
export interface Camera {
  /** World to camera rotation, row-major. */
  r: Mat3;
  t: V3;
  /** Focal length in pixels. */
  f: number;
  cx: number;
  cy: number;
  width: number;
  height: number;
}

export type Rgb = [number, number, number];

/** Geometry nearer the camera plane than this is cut away, metres. */
export const NEAR = 0.05;

/**
 * Two surfaces whose depths agree to this fraction count as the same depth, and the one drawn
 * first keeps the pixel. Floors and beams share their top plane, and without this the pixel
 * would go to whichever rounding error favoured.
 */
const SAME_DEPTH = 1e-5;

/** The same camera for a picture `s` times the size, for supersampling or a resized photo. */
export function scaleCamera(camera: Camera, s: number): Camera {
  return { ...camera, f: camera.f * s, cx: camera.cx * s, cy: camera.cy * s, width: Math.round(camera.width * s), height: Math.round(camera.height * s) };
}

export function toCamera(camera: Camera, p: V3): V3 {
  const r = camera.r;
  return [
    r[0] * p[0] + r[1] * p[1] + r[2] * p[2] + camera.t[0],
    r[3] * p[0] + r[4] * p[1] + r[5] * p[2] + camera.t[1],
    r[6] * p[0] + r[7] * p[1] + r[8] * p[2] + camera.t[2],
  ];
}

/** Where a world point lands in the picture, or undefined when it is not in front of the camera. */
export function projectPoint(camera: Camera, p: V3): [number, number] | undefined {
  const c = toCamera(camera, p);
  if (c[2] < NEAR) return undefined;
  return [camera.cx + (camera.f * c[0]) / c[2], camera.cy + (camera.f * c[1]) / c[2]];
}

/**
 * A camera at `eye` looking at `target`, held level unless `rollDeg` tips it (clockwise as the
 * photographer sees it). World y is up. The principal point is the centre of the picture.
 */
export function lookAt(eye: V3, target: V3, f: number, width: number, height: number, rollDeg = 0): Camera {
  const fwd: V3 = [target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]];
  const fl = Math.hypot(fwd[0], fwd[1], fwd[2]) || 1;
  const z: V3 = [fwd[0] / fl, fwd[1] / fl, fwd[2] / fl];
  // Right is forwards × up; straight up or down has no level right, so fall back to world x.
  let x: V3 = [-z[2], 0, z[0]];
  const xl = Math.hypot(x[0], x[2]);
  x = xl < 1e-9 ? [1, 0, 0] : [x[0] / xl, 0, x[2] / xl];
  let y: V3 = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  if (rollDeg !== 0) {
    const a = (rollDeg * Math.PI) / 180;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const rx: V3 = [x[0] * c + y[0] * s, x[1] * c + y[1] * s, x[2] * c + y[2] * s];
    y = [y[0] * c - x[0] * s, y[1] * c - x[1] * s, y[2] * c - x[2] * s];
    x = rx;
  }
  const r: Mat3 = [x[0], x[1], x[2], y[0], y[1], y[2], z[0], z[1], z[2]];
  const t: V3 = [-(x[0] * eye[0] + x[1] * eye[1] + x[2] * eye[2]), -(y[0] * eye[0] + y[1] * eye[1] + y[2] * eye[2]), -(z[0] * eye[0] + z[1] * eye[1] + z[2] * eye[2])];
  return { r, t, f, cx: width / 2, cy: height / 2, width, height };
}

/** The camera's position in world coordinates: −rᵀ·t. */
export function cameraPosition(camera: Camera): V3 {
  const { r, t } = camera;
  return [-(r[0] * t[0] + r[3] * t[1] + r[6] * t[2]), -(r[1] * t[0] + r[4] * t[1] + r[7] * t[2]), -(r[2] * t[0] + r[5] * t[1] + r[8] * t[2])];
}

/**
 * What is drawn into. `depth` holds 1/z of the nearest surface at each pixel (0 where nothing
 * was drawn); 1/z, unlike z, varies linearly across a triangle on screen, so interpolating it
 * gives the true depth at every pixel. `ids` and `rgb` are optional layers written by the same
 * depth test: which thing is at the pixel, and what colour it is.
 */
export class Frame {
  readonly depth: Float32Array;
  readonly ids: Uint16Array | undefined;
  readonly rgb: Uint8Array | undefined;
  /**
   * With `coverage`, how many pixels each id would cover with nothing in front of it:
   * `whole[id]`. Everything with one id must be drawn together, one id after another.
   */
  readonly whole: Uint32Array | undefined;
  private readonly stamp: Uint16Array | undefined;

  constructor(
    readonly width: number,
    readonly height: number,
    layers: { ids?: boolean; rgb?: boolean; coverage?: boolean } = { ids: true, rgb: true },
  ) {
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) throw new RangeError('A frame needs a whole number of pixels each way.');
    this.depth = new Float32Array(width * height);
    this.ids = layers.ids ? new Uint16Array(width * height) : undefined;
    this.rgb = layers.rgb ? new Uint8Array(width * height * 3) : undefined;
    this.whole = layers.coverage ? new Uint32Array(65536) : undefined;
    this.stamp = layers.coverage ? new Uint16Array(width * height) : undefined;
  }

  /** The per-pixel record of which id was last counted there. Internal to the fill loop. */
  coverageStamp(): Uint16Array | undefined {
    return this.stamp;
  }

  /** Paint every pixel one colour, behind everything. */
  fill(colour: Rgb) {
    const rgb = this.rgb;
    if (!rgb) return;
    for (let i = 0; i < rgb.length; i += 3) {
      rgb[i] = colour[0];
      rgb[i + 1] = colour[1];
      rgb[i + 2] = colour[2];
    }
  }

  /** Depth in metres along the camera's axis at a pixel, or Infinity where nothing was drawn. */
  depthAt(x: number, y: number): number {
    const w = this.depth[y * this.width + x] ?? 0;
    return w > 0 ? 1 / w : Number.POSITIVE_INFINITY;
  }
}

// Scratch space for clipping one triangle against the near plane: at most four corners come out.
const clipped = new Float64Array(12);

/** Cut a camera-space triangle at z = NEAR. Returns how many corners are left (0, 3 or 4), in `clipped`. */
function clipNear(a: V3, b: V3, c: V3): number {
  const pts = [a, b, c];
  let n = 0;
  for (let i = 0; i < 3; i++) {
    const p = pts[i] as V3;
    const q = pts[(i + 1) % 3] as V3;
    const pin = p[2] >= NEAR;
    const qin = q[2] >= NEAR;
    if (pin) {
      clipped[n * 3] = p[0];
      clipped[n * 3 + 1] = p[1];
      clipped[n * 3 + 2] = p[2];
      n++;
    }
    if (pin !== qin) {
      // The edge crosses the plane: keep the point where it does.
      const k = (NEAR - p[2]) / (q[2] - p[2]);
      clipped[n * 3] = p[0] + (q[0] - p[0]) * k;
      clipped[n * 3 + 1] = p[1] + (q[1] - p[1]) * k;
      clipped[n * 3 + 2] = NEAR;
      n++;
    }
  }
  return n;
}

/** Fill one triangle given in picture coordinates, each corner with its 1/z. */
function fillTriangle(frame: Frame, x0: number, y0: number, w0: number, x1: number, y1: number, w1: number, x2: number, y2: number, w2: number, id: number, colour: Rgb | undefined) {
  const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
  if (!Number.isFinite(area) || Math.abs(area) < 1e-12) return;
  const { width, height, depth, ids, rgb, whole } = frame;
  const stamp = frame.coverageStamp();
  // Pixels whose centres can lie inside: centre of pixel i is at i + 0.5.
  const xa = Math.max(0, Math.ceil(Math.min(x0, x1, x2) - 0.5));
  const xb = Math.min(width - 1, Math.floor(Math.max(x0, x1, x2) - 0.5));
  const ya = Math.max(0, Math.ceil(Math.min(y0, y1, y2) - 0.5));
  const yb = Math.min(height - 1, Math.floor(Math.max(y0, y1, y2) - 0.5));
  if (xa > xb || ya > yb) return;
  const inv = 1 / area;
  // Barycentric weights are affine in the pixel position: l = lx·px + ly·py + l0.
  const ax = (y1 - y2) * inv;
  const ay = (x2 - x1) * inv;
  const a0 = (x1 * y2 - x2 * y1) * inv;
  const bx = (y2 - y0) * inv;
  const by = (x0 - x2) * inv;
  const b0 = (x2 * y0 - x0 * y2) * inv;
  // So is 1/z.
  const wx = ax * w0 + bx * w1 + (-ax - bx) * w2;
  const wy = ay * w0 + by * w1 + (-ay - by) * w2;
  const wc = a0 * w0 + b0 * w1 + (1 - a0 - b0) * w2;
  const eps = -1e-9;
  for (let y = ya; y <= yb; y++) {
    const py = y + 0.5;
    let la = ax * (xa + 0.5) + ay * py + a0;
    let lb = bx * (xa + 0.5) + by * py + b0;
    let w = wx * (xa + 0.5) + wy * py + wc;
    let i = y * width + xa;
    for (let x = xa; x <= xb; x++, i++, la += ax, lb += bx, w += wx) {
      if (la < eps || lb < eps || 1 - la - lb < eps) continue;
      // Counted before the depth test: this is the element's own footprint, hidden parts included.
      if (stamp && whole && stamp[i] !== id) {
        stamp[i] = id;
        whole[id] = (whole[id] as number) + 1;
      }
      if (!(w > (depth[i] as number) * (1 + SAME_DEPTH))) continue;
      depth[i] = w;
      if (ids) ids[i] = id;
      if (rgb && colour) {
        rgb[i * 3] = colour[0];
        rgb[i * 3 + 1] = colour[1];
        rgb[i * 3 + 2] = colour[2];
      }
    }
  }
}

/**
 * Draw one triangle whose corners are already in camera coordinates. The part behind the near
 * plane is cut away first, so a triangle that passes through the camera plane neither vanishes
 * nor wraps round to the other side of the picture.
 */
export function drawTriangle(frame: Frame, camera: Camera, a: V3, b: V3, c: V3, id: number, colour?: Rgb) {
  const n = clipNear(a, b, c);
  if (n < 3) return;
  const { f, cx, cy } = camera;
  const w0 = 1 / (clipped[2] as number);
  const x0 = cx + f * (clipped[0] as number) * w0;
  const y0 = cy + f * (clipped[1] as number) * w0;
  for (let k = 1; k + 1 < n; k++) {
    const w1 = 1 / (clipped[k * 3 + 2] as number);
    const w2 = 1 / (clipped[k * 3 + 5] as number);
    fillTriangle(
      frame,
      x0,
      y0,
      w0,
      cx + f * (clipped[k * 3] as number) * w1,
      cy + f * (clipped[k * 3 + 1] as number) * w1,
      w1,
      cx + f * (clipped[k * 3 + 3] as number) * w2,
      cy + f * (clipped[k * 3 + 4] as number) * w2,
      w2,
      id,
      colour,
    );
  }
}

/** The six faces of a box as corner indices, with the axis (0, 1, 2) and side each faces. */
const FACES: readonly { corners: readonly [number, number, number, number]; axis: 0 | 1 | 2; sign: 1 | -1 }[] = [
  // Corner k has bit 0 set for +u, bit 1 for +v, bit 2 for +w.
  { corners: [1, 3, 7, 5], axis: 0, sign: 1 },
  { corners: [0, 4, 6, 2], axis: 0, sign: -1 },
  { corners: [2, 6, 7, 3], axis: 1, sign: 1 },
  { corners: [0, 1, 5, 4], axis: 1, sign: -1 },
  { corners: [4, 5, 7, 6], axis: 2, sign: 1 },
  { corners: [0, 2, 3, 1], axis: 2, sign: -1 },
];

/**
 * Draw a solid box given by its centre and three half-edges at right angles (world
 * coordinates). `shade` is asked for the colour of each face that looks at the camera, given
 * the direction the face points; without it only depth and ids are written.
 */
export function drawBox(frame: Frame, camera: Camera, centre: V3, half: readonly [V3, V3, V3], id: number, shade?: (normal: V3) => Rgb) {
  const c = toCamera(camera, centre);
  const r = camera.r;
  // The half-edges turned into the camera's frame.
  const h = half.map((v): V3 => [r[0] * v[0] + r[1] * v[1] + r[2] * v[2], r[3] * v[0] + r[4] * v[1] + r[5] * v[2], r[6] * v[0] + r[7] * v[1] + r[8] * v[2]]) as [V3, V3, V3];
  const corners: V3[] = [];
  let anyInFront = false;
  for (let k = 0; k < 8; k++) {
    const su = k & 1 ? 1 : -1;
    const sv = k & 2 ? 1 : -1;
    const sw = k & 4 ? 1 : -1;
    const p: V3 = [c[0] + su * h[0][0] + sv * h[1][0] + sw * h[2][0], c[1] + su * h[0][1] + sv * h[1][1] + sw * h[2][1], c[2] + su * h[0][2] + sv * h[1][2] + sw * h[2][2]];
    if (p[2] >= NEAR) anyInFront = true;
    corners.push(p);
  }
  if (!anyInFront) return;
  for (const face of FACES) {
    const hc = h[face.axis];
    const p = corners[face.corners[0]] as V3;
    // A face looks at the camera when its outward direction points back towards the eye.
    const towards = -(hc[0] * p[0] + hc[1] * p[1] + hc[2] * p[2]) * face.sign;
    if (towards <= 0) continue;
    let colour: Rgb | undefined;
    if (shade) {
      const hw = half[face.axis];
      const len = Math.hypot(hw[0], hw[1], hw[2]) || 1;
      colour = shade([(hw[0] * face.sign) / len, (hw[1] * face.sign) / len, (hw[2] * face.sign) / len]);
    }
    const [i0, i1, i2, i3] = face.corners;
    drawTriangle(frame, camera, corners[i0] as V3, corners[i1] as V3, corners[i2] as V3, id, colour);
    drawTriangle(frame, camera, corners[i0] as V3, corners[i2] as V3, corners[i3] as V3, id, colour);
  }
}

/** A flat rectangle given by a corner and its two edges (world coordinates), seen from either side. */
export function drawRectangle(frame: Frame, camera: Camera, corner: V3, u: V3, v: V3, id: number, colour?: Rgb) {
  const a = toCamera(camera, corner);
  const b = toCamera(camera, [corner[0] + u[0], corner[1] + u[1], corner[2] + u[2]]);
  const c = toCamera(camera, [corner[0] + u[0] + v[0], corner[1] + u[1] + v[1], corner[2] + u[2] + v[2]]);
  const d = toCamera(camera, [corner[0] + v[0], corner[1] + v[1], corner[2] + v[2]]);
  drawTriangle(frame, camera, a, b, c, id, colour);
  drawTriangle(frame, camera, a, c, d, id, colour);
}

/**
 * Average each `s` × `s` block of a supersampled colour layer into one pixel. Drawing large and
 * averaging down is the plainest way to soften the stair-steps of a rasteriser.
 */
export function downsample(rgb: Uint8Array, width: number, height: number, s: number): Uint8Array {
  if (s === 1) return rgb;
  const w = Math.floor(width / s);
  const h = Math.floor(height / s);
  const out = new Uint8Array(w * h * 3);
  const n = s * s;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let dy = 0; dy < s; dy++) {
        let i = ((y * s + dy) * width + x * s) * 3;
        for (let dx = 0; dx < s; dx++, i += 3) {
          r += rgb[i] as number;
          g += rgb[i + 1] as number;
          b += rgb[i + 2] as number;
        }
      }
      const o = (y * w + x) * 3;
      out[o] = Math.round(r / n);
      out[o + 1] = Math.round(g / n);
      out[o + 2] = Math.round(b / n);
    }
  }
  return out;
}
