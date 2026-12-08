import QRCode from 'qrcode';
import sharp from 'sharp';
import { BRAND } from '../../shared/brand.js';
import type { V3 } from '../../shared/pose/linalg.js';
import { anchorLink } from '../../shared/qr/link.js';
import type { Anchor, BuildingElement, Project } from '../../shared/types.js';
import { type Camera, Frame, NEAR, type Rgb, downsample, drawBox, drawRectangle, lookAt, scaleCamera, toCamera } from './raster.js';
import { type ColourFor, DESIGN_GROUND, DESIGN_LIGHT, type Light, PAPER, designColour, drawElements, hexRgb, lit, toLinear } from './scene.js';

/**
 * Synthetic site photographs, for tests and for trying the photo check by hand. The building
 * as it was put up is drawn by the rasteriser from a camera whose pose is known exactly, and
 * each QR sheet is drawn into the picture as a flat printed code at its anchor's true place.
 * Nothing here is a real photograph: there is no lens distortion, no motion blur, no clutter in
 * front of the sheet and no creased paper, so results on these pictures are a best case.
 */

/** A printed sheet to draw: where it is, and the text its code carries. */
export interface Sheet {
  anchor: Anchor;
  link: string;
}

export interface SyntheticOptions {
  project: Project;
  /** What stands on site. Defaults to the design itself. */
  built?: readonly BuildingElement[];
  /** The true camera. Its width and height are the size of the photograph. */
  camera: Camera;
  /** The sheets in the scene. Defaults to the project's upright anchors, linking to `origin`. */
  sheets?: readonly Sheet[];
  origin?: string;
  /** `site` paints concrete, brick and sky; `design` uses the design picture's own colours. */
  look?: 'site' | 'design';
  supersample?: number;
  /** Standard deviation of sensor noise added to every pixel, in grey levels. */
  noise?: number;
  /** Gaussian blur in pixels, for an out-of-focus or shaken photograph. */
  blur?: number;
  quality?: number;
  /** Written to the file's EXIF as the 35 mm equivalent focal length, as a phone does. */
  focalLength35?: number;
}

export interface SyntheticPhoto {
  jpeg: Buffer;
  width: number;
  height: number;
  /** The camera the picture was drawn from: the truth a recovered pose is compared with. */
  camera: Camera;
}

/** The address printed on synthetic sheets. `.test` never resolves, so no real site is named. */
export const SYNTHETIC_ORIGIN = `https://${BRAND.slug}.test`;

const unit = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

const SITE_LIGHT: Light = {
  sun: unit([-16, 26, 20]),
  sunStrength: 2.4,
  sky: [1.15 * toLinear(0xdf), 1.15 * toLinear(0xea), 1.15 * toLinear(0xf5)],
  ground: [1.15 * toLinear(0x8a), 1.15 * toLinear(0x7a), 1.15 * toLinear(0x66)],
};
const SKY: Rgb = [0xbf, 0xd4, 0xe6];

const SITE = {
  concrete: hexRgb('#a3a29b'),
  slab: hexRgb('#8b8a80'),
  brick: hexRgb('#a54b30'),
  rebar: hexRgb('#6b3a22'),
  rail: hexRgb('#d9a400'),
  toe: hexRgb('#b23b2e'),
  bamboo: hexRgb('#b99a5b'),
  plank: hexRgb('#7a5a3a'),
  prop: hexRgb('#8c2f24'),
  ground: hexRgb('#9b8468'),
  fill: hexRgb('#8e8d87'),
  plaster: hexRgb('#d8cdb8'),
  compound: hexRgb('#cfc7b6'),
  board: hexRgb('#5c5346'),
  paper: [246, 246, 242] as Rgb,
  ink: [22, 22, 24] as Rgb,
};

/** The materials of the browser's simulated site, as flat colours. */
const siteColour: ColourFor = (el, role) => {
  switch (el.kind) {
    case 'wall':
      return SITE.brick;
    case 'slab':
      return SITE.slab;
    case 'starter_bars':
      return SITE.rebar;
    case 'guardrail':
      return role === 'toe' ? SITE.toe : SITE.rail;
    case 'scaffold':
      return role === 'deck' ? SITE.plank : SITE.bamboo;
    case 'props':
      return role === 'deck' ? SITE.plank : SITE.prop;
    default:
      return SITE.concrete;
  }
};

/** The code's own axes in model coordinates for an upright sheet: right, up, and out of the paper. */
export function sheetAxes(anchor: Anchor): { right: V3; up: V3; out: V3 } {
  const c = Math.cos(anchor.yaw);
  const s = Math.sin(anchor.yaw);
  return { right: [c, 0, -s], up: [0, 1, 0], out: [s, 0, c] };
}

/**
 * Draw a flat printed rectangle whose colour at each point is given by `texel(x, y)`, in metres
 * right and up from its centre. Each pixel is sampled `sub` × `sub` times through the camera,
 * so fine print is averaged the way a sensor averages it rather than picked at one point.
 */
export function drawPrinted(frame: Frame, camera: Camera, centre: V3, right: V3, up: V3, halfWidth: number, halfHeight: number, texel: (x: number, y: number) => Rgb, sub = 3) {
  const rgb = frame.rgb;
  if (!rgb) return;
  const { f, cx, cy, r } = camera;
  const turn = (v: V3): V3 => [r[0] * v[0] + r[1] * v[1] + r[2] * v[2], r[3] * v[0] + r[4] * v[1] + r[5] * v[2], r[6] * v[0] + r[7] * v[1] + r[8] * v[2]];
  const c = toCamera(camera, centre);
  const u = turn(right);
  const v = turn(up);
  const n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const nc = n[0] * c[0] + n[1] * c[1] + n[2] * c[2];
  // The pixels the rectangle can touch; the whole frame if a corner is behind the camera.
  let x0 = 0;
  let y0 = 0;
  let x1 = frame.width - 1;
  let y1 = frame.height - 1;
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [c[0] + (a as number) * halfWidth * u[0] + (b as number) * halfHeight * v[0], c[1] + (a as number) * halfWidth * u[1] + (b as number) * halfHeight * v[1], c[2] + (a as number) * halfWidth * u[2] + (b as number) * halfHeight * v[2]] as V3);
  if (corners.every((p) => p[2] >= NEAR)) {
    const xs = corners.map((p) => cx + (f * p[0]) / p[2]);
    const ys = corners.map((p) => cy + (f * p[1]) / p[2]);
    x0 = Math.max(0, Math.floor(Math.min(...xs)));
    x1 = Math.min(frame.width - 1, Math.ceil(Math.max(...xs)));
    y0 = Math.max(0, Math.floor(Math.min(...ys)));
    y1 = Math.min(frame.height - 1, Math.ceil(Math.max(...ys)));
  }
  const total = sub * sub;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = y * frame.width + x;
      let hit = 0;
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let nearest = 0;
      for (let sy = 0; sy < sub; sy++) {
        for (let sx = 0; sx < sub; sx++) {
          // The ray through this sample, and where it meets the rectangle's plane.
          const dx = (x + (sx + 0.5) / sub - cx) / f;
          const dy = (y + (sy + 0.5) / sub - cy) / f;
          const along = n[0] * dx + n[1] * dy + n[2];
          if (Math.abs(along) < 1e-12) continue;
          const z = nc / along;
          if (z < NEAR) continue;
          const px = dx * z - c[0];
          const py = dy * z - c[1];
          const pz = z - c[2];
          const a = px * u[0] + py * u[1] + pz * u[2];
          const b = px * v[0] + py * v[1] + pz * v[2];
          if (Math.abs(a) > halfWidth || Math.abs(b) > halfHeight) continue;
          const w = 1 / z;
          if (w <= (frame.depth[i] as number)) continue;
          const colour = texel(a, b);
          sr += colour[0];
          sg += colour[1];
          sb += colour[2];
          if (w > nearest) nearest = w;
          hit++;
        }
      }
      if (hit === 0) continue;
      const keep = total - hit;
      rgb[i * 3] = Math.round((sr + keep * (rgb[i * 3] as number)) / total);
      rgb[i * 3 + 1] = Math.round((sg + keep * (rgb[i * 3 + 1] as number)) / total);
      rgb[i * 3 + 2] = Math.round((sb + keep * (rgb[i * 3 + 2] as number)) / total);
      if (hit * 2 >= total) frame.depth[i] = nearest;
    }
  }
}

/** Half the width and height of the white sheet a code is printed on, metres: A4, upright. */
const SHEET = { halfWidth: 0.105, halfHeight: 0.1485 };

function drawSheet(frame: Frame, camera: Camera, sheet: Sheet, light: Light, sub: number) {
  const { anchor } = sheet;
  const { right, up, out } = sheetAxes(anchor);
  const [px, py, pz] = anchor.position;
  // A board behind the paper, on a post when the sheet is within reach of the ground.
  const back: V3 = [px - out[0] * 0.008, py, pz - out[2] * 0.008];
  const board: [V3, V3, V3] = [[right[0] * 0.125, 0, right[2] * 0.125], [0, 0.17, 0], [out[0] * 0.006, 0, out[2] * 0.006]];
  drawBox(frame, camera, back, board, 0, (normal) => lit(SITE.board, normal, light));
  if (py < 3) {
    const post: [V3, V3, V3] = [[right[0] * 0.02, 0, right[2] * 0.02], [0, (py - 0.17) / 2, 0], [out[0] * 0.02, 0, out[2] * 0.02]];
    drawBox(frame, camera, [px - out[0] * 0.035, (py - 0.17) / 2, pz - out[2] * 0.035], post, 0, (normal) => lit(SITE.board, normal, light));
  }
  const qr = QRCode.create(sheet.link, { errorCorrectionLevel: 'M' });
  const n = qr.modules.size;
  const dark = qr.modules.data;
  const size = anchor.codeSize;
  const paper = lit(SITE.paper, out, light);
  const ink = lit(SITE.ink, out, light);
  // The code's centre is the anchor's position; the paper round it is the quiet zone.
  drawPrinted(
    frame,
    camera,
    anchor.position,
    right,
    up,
    SHEET.halfWidth,
    SHEET.halfHeight,
    (x, y) => {
      if (Math.abs(x) >= size / 2 || Math.abs(y) >= size / 2) return paper;
      const col = Math.min(n - 1, Math.floor(((x + size / 2) / size) * n));
      const row = Math.min(n - 1, Math.floor(((size / 2 - y) / size) * n));
      return dark[row * n + col] ? ink : paper;
    },
    sub,
  );
}

/** What surrounds the block on the simulated site, as plain boxes: enough to not be a void. */
function drawSurroundings(frame: Frame, camera: Camera, project: Project, light: Light) {
  const w = project.gridX[project.gridX.length - 1] ?? 0;
  const d = project.gridZ[project.gridZ.length - 1] ?? 0;
  const block = (size: V3, centre: V3, colour: Rgb) => drawBox(frame, camera, centre, [[size[0] / 2, 0, 0], [0, size[1] / 2, 0], [0, 0, size[2] / 2]], 0, (normal) => lit(colour, normal, light));
  const plinth = project.levels[0] ?? 0;
  if (plinth > 0.05) block([w + 0.2, plinth - 0.02, d + 0.2], [w / 2, (plinth - 0.02) / 2, d / 2], SITE.fill);
  block([w + 34, 1.8, 0.23], [w / 2 + 1, 0.9, -20], SITE.compound);
  block([0.23, 1.8, 46], [-16, 0.9, 3], SITE.compound);
  block([0.23, 1.8, 46], [w + 18, 0.9, 3], SITE.compound);
  block([7, 7.7, 9], [w + 11.8, 3.85, 9], SITE.plaster);
  block([9, 12, 8], [w + 26, 6, -6], hexRgb('#c9c2d0'));
  block([10, 9, 9], [w / 2 - 3, 4.5, -27], hexRgb('#cdbfa9'));
  block([8, 10.5, 12], [-23, 5.25, 6], hexRgb('#d3c9bc'));
}

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Where a person using an anchor stands, as a camera: at its `stand`, looking at its target. */
export function standCamera(anchor: Anchor, width: number, height: number, f = 0.78 * Math.max(width, height)): Camera {
  if (!anchor.stand) throw new Error(`Anchor ${anchor.id} has no standing position.`);
  return lookAt(anchor.stand.eye, anchor.stand.target, f, width, height);
}

/** Draw a synthetic photograph of the site and encode it as a JPEG. */
export async function syntheticPhoto(options: SyntheticOptions): Promise<SyntheticPhoto> {
  const { project, camera } = options;
  const built = options.built ?? project.elements;
  const design = options.look === 'design';
  const light = design ? DESIGN_LIGHT : SITE_LIGHT;
  const s = options.supersample ?? 2;
  const big = scaleCamera(camera, s);
  const frame = new Frame(big.width, big.height, { rgb: true });
  if (design) {
    frame.fill(PAPER);
    drawRectangle(frame, big, [-150, -0.02, -150], [300, 0, 0], [0, 0, 300], 0, DESIGN_GROUND);
  } else {
    frame.fill(SKY);
    drawRectangle(frame, big, [-200, 0, -200], [400, 0, 0], [0, 0, 400], 0, lit(SITE.ground, [0, 1, 0], light));
    drawSurroundings(frame, big, project, light);
  }
  drawElements(frame, big, built, design ? designColour : siteColour, light);
  const sheets = options.sheets ?? project.anchors.filter((a) => a.kind === 'upright').map((anchor) => ({ anchor, link: anchorLink(options.origin ?? SYNTHETIC_ORIGIN, project.id, anchor.id) }));
  // Six samples a side for each pixel of the finished photo, however the frame is supersampled.
  for (const sheet of sheets) drawSheet(frame, big, sheet, light, Math.max(2, Math.ceil(6 / s)));
  const rgb = downsample(frame.rgb as Uint8Array, big.width, big.height, s);
  const { width, height } = camera;
  if (options.noise) {
    const rand = seeded(20261);
    for (let i = 0; i < rgb.length; i++) {
      // Sum of uniforms: close enough to a bell curve for sensor noise.
      const g = (rand() + rand() + rand() + rand() - 2) * Math.sqrt(3);
      rgb[i] = Math.min(255, Math.max(0, Math.round((rgb[i] as number) + g * options.noise)));
    }
  }
  let image = sharp(Buffer.from(rgb.buffer, rgb.byteOffset, rgb.byteLength), { raw: { width, height, channels: 3 } });
  if (options.blur) image = image.blur(options.blur);
  image = image.jpeg({ quality: options.quality ?? 92 });
  if (options.focalLength35) image = image.withExif({ IFD2: { FocalLengthIn35mmFilm: String(Math.round(options.focalLength35)) } });
  return { jpeg: await image.toBuffer(), width, height, camera };
}
