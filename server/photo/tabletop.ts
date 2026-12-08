import QRCode from 'qrcode';
import sharp from 'sharp';
import type { Equipment } from '../../shared/equipment.js';
import { floorSheetPrint } from '../../shared/place/sheet.js';
import type { V3 } from '../../shared/pose/linalg.js';
import { anchorLink } from '../../shared/qr/link.js';
import type { Anchor, Project } from '../../shared/types.js';
import { type Camera, Frame, type Rgb, downsample, drawBox, drawRectangle, lookAt, scaleCamera } from '../render/raster.js';
import { DESIGN_LIGHT, lit } from '../render/scene.js';
import { SYNTHETIC_ORIGIN, type SyntheticPhoto, drawPrinted } from '../render/synthetic.js';

/**
 * Pictures of a floor sheet lying on a table with boxes on it, drawn by code from a camera
 * whose pose is known exactly. They are not photographs: no lens distortion, no curl in the
 * paper, no glare and no clutter, so what is measured on them is a best case.
 *
 * Everything is in model metres. The table is the floor of the sheet's level at life size, the
 * printed code is a 3 m square lying on it, a box is the unit at its real size, and the camera
 * stands 50 times farther off than the phone would. Through a pinhole that is the same picture
 * as the 1:50 table, and the truth is in the units the place code answers in.
 */

/** A box set on the table. */
export interface BoxOnTable {
  /** Real size, metres: length, width, height. */
  size: [number, number, number];
  /** Centre on the floor, metres from grid A1. */
  x: number;
  z: number;
  /** True when the length runs along Z, not X. */
  alongZ?: boolean;
}

export interface TabletopOptions {
  project: Project;
  /** The floor sheet that lies on the table. */
  anchor: Anchor;
  /** The true camera, in model metres. Its width and height are the size of the picture. */
  camera: Camera;
  boxes?: BoxOnTable[];
  origin?: string;
  /** Leave the sheet out: a close-up with no sheet in it. */
  noSheet?: boolean;
  /** Draw the sheet with a plain patch over its code: a hand over the code. */
  codeCovered?: boolean;
  supersample?: number;
  /** Standard deviation of sensor noise added to every pixel, in grey levels. */
  noise?: number;
  /** Gaussian blur in pixels. */
  blur?: number;
  quality?: number;
  /** Written to the file's EXIF as the 35 mm equivalent focal length, as a phone does. */
  focalLength35?: number;
}

export interface TableView {
  /** Where the camera looks, model metres; two numbers are a point on the floor. */
  target: [number, number] | V3;
  /** Distance from the target on the real table, metres: the camera stands this times the sheet's scale away. */
  onTableM: number;
  elevationDeg: number;
  /** 0 looks from high Z towards low Z, the reader's side of the page. */
  azimuthDeg: number;
  width: number;
  height: number;
  /** Focal length in pixels. 0.78 of the longer side when left out. */
  f?: number;
  rollDeg?: number;
}

const TABLE: Rgb = [155, 132, 104];
const PAPER: Rgb = [246, 246, 242];
const INK: Rgb = [22, 22, 24];
const COVER: Rgb = [70, 62, 54];
const BOX: Rgb = [240, 238, 232];

/** The camera for a view of the table: `onTableM` metres from the target on the real table, `elevationDeg` above the floor. */
export function tableCamera(project: Project, anchor: Anchor, view: TableView): Camera {
  void project;
  const target: V3 = view.target.length === 2 ? [view.target[0], anchor.position[1], view.target[1]] : [view.target[0], view.target[1], view.target[2]];
  const d = view.onTableM * anchor.scaleDown;
  const el = (view.elevationDeg * Math.PI) / 180;
  const az = (view.azimuthDeg * Math.PI) / 180;
  const eye: V3 = [target[0] + d * Math.cos(el) * Math.sin(az), target[1] + d * Math.sin(el), target[2] + d * Math.cos(el) * Math.cos(az)];
  return lookAt(eye, target, view.f ?? 0.78 * Math.max(view.width, view.height), view.width, view.height, view.rollDeg ?? 0);
}

/** The box a unit makes on one of its pad's sheets: its real size, centred on the pad, its length along the pad's longer side. */
export function boxOfUnit(equipment: Equipment, tag: string, padId: string): BoxOnTable {
  const unit = equipment.units.find((u) => u.tag === tag);
  if (!unit) throw new Error(`There is no unit ${tag} in the equipment list.`);
  const pad = equipment.pads.find((p) => p.id === padId);
  if (!pad) throw new Error(`There is no pad ${padId} in the equipment list.`);
  return { size: [unit.length, unit.width, unit.height], x: pad.x, z: pad.z, alongZ: pad.sizeZ > pad.sizeX };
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

/** Distance from a point to a segment, millimetres. */
function segmentDistance(x: number, y: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / len2));
  return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
}

/** Draw the picture of the table and encode it as a JPEG. */
export async function tabletopPhoto(options: TabletopOptions): Promise<SyntheticPhoto> {
  const { project, anchor, camera } = options;
  const floorY = anchor.position[1];
  const s = options.supersample ?? 2;
  const big = scaleCamera(camera, s);
  const frame = new Frame(big.width, big.height, { rgb: true });
  frame.fill(TABLE);
  const reach = 100;
  const centre: V3 = [(project.gridX[project.gridX.length - 1] ?? 0) / 2, floorY, (project.gridZ[project.gridZ.length - 1] ?? 0) / 2];
  // The table: one rectangle a centimetre under the floor, larger than anything the camera sees of it.
  drawRectangle(frame, big, [centre[0] - reach, floorY - 0.01, centre[2] - reach], [2 * reach, 0, 0], [0, 0, 2 * reach], 0, TABLE);

  if (!options.noSheet) {
    const print = floorSheetPrint(project, anchor);
    const qr = QRCode.create(anchorLink(options.origin ?? SYNTHETIC_ORIGIN, project.id, anchor.id), { errorCorrectionLevel: 'M' });
    const n = qr.modules.size;
    const dark = qr.modules.data;
    const scale = anchor.scaleDown;
    const { width: pageW, height: pageH } = print.page;
    const { code, codeClear, outline } = print;
    const inside = (r: { x: number; y: number; width: number; height: number }, x: number, y: number) => x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;
    const edges = (r: { x: number; y: number; width: number; height: number }) =>
      [
        [r.x, r.y, r.x + r.width, r.y],
        [r.x + r.width, r.y, r.x + r.width, r.y + r.height],
        [r.x + r.width, r.y + r.height, r.x, r.y + r.height],
        [r.x, r.y + r.height, r.x, r.y],
      ] as const;
    const heavy = [...edges(outline), ...print.pads.flatMap((p) => edges(p.rect))];
    const texel = (px: number, py: number): Rgb => {
      // Millimetres from the top-left corner of the page.
      const x = pageW / 2 + (px * 1000) / scale;
      const y = pageH / 2 - (py * 1000) / scale;
      if (options.codeCovered && inside(codeClear, x, y)) return COVER;
      if (inside(code, x, y)) {
        const col = Math.min(n - 1, Math.floor(((x - code.x) / code.width) * n));
        const row = Math.min(n - 1, Math.floor(((y - code.y) / code.height) * n));
        return dark[row * n + col] ? INK : PAPER;
      }
      for (const [x1, y1, x2, y2] of heavy) if (segmentDistance(x, y, x1, y1, x2, y2) <= 0.25) return INK;
      for (const g of print.gridLines) if (segmentDistance(x, y, g.x1, g.y1, g.x2, g.y2) <= 0.125) return INK;
      return PAPER;
    };
    drawPrinted(frame, big, centre, [1, 0, 0], [0, 0, -1], ((pageW / 2) * scale) / 1000, ((pageH / 2) * scale) / 1000, texel, Math.max(2, Math.ceil(6 / s)));
  }

  for (const box of options.boxes ?? []) {
    const [length, width, height] = box.size;
    const along: V3 = box.alongZ ? [0, 0, length / 2] : [length / 2, 0, 0];
    const across: V3 = box.alongZ ? [width / 2, 0, 0] : [0, 0, width / 2];
    drawBox(frame, big, [box.x, floorY + height / 2, box.z], [along, [0, height / 2, 0], across], 0, (normal) => lit(BOX, normal, DESIGN_LIGHT));
  }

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
