import { type Seen, readIds } from '../../shared/check/visible.js';
import type { V3 } from '../../shared/pose/linalg.js';
import { KIND_COLOUR } from '../../shared/scene/palette.js';
import { type Part, type PartRole, partsOf } from '../../shared/scene/parts.js';
import type { BuildingElement } from '../../shared/types.js';
import { type Camera, Frame, type Rgb, downsample, drawBox, drawRectangle, scaleCamera } from './raster.js';

/**
 * The project's elements drawn with the rasteriser: once as an ID buffer, to learn which
 * element is at each pixel, and once in colour, as the design picture a check compares the
 * site with. Both use the same pieces as the browser (`shared/scene/parts.ts`).
 */

export function hexRgb(hex: string): Rgb {
  const n = Number.parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export const toLinear = (v: number) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const toSrgb = (v: number) => {
  const c = Math.min(1, Math.max(0, v));
  return Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055));
};

/** Daylight for flat shading: a sun from one direction and a sky that is brighter than the ground. */
export interface Light {
  /** Unit vector pointing from the scene towards the sun. */
  sun: V3;
  sunStrength: number;
  /** Light from above and from below, as linear RGB. */
  sky: [number, number, number];
  ground: [number, number, number];
}

function unit(v: V3): V3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

/** The light the browser's design picture is drawn under, so the two pictures read alike. */
export const DESIGN_LIGHT: Light = {
  sun: unit([-8, 20, 14]),
  sunStrength: 1.6,
  sky: [1.5, 1.5, 1.5],
  ground: [1.5 * toLinear(0x8a), 1.5 * toLinear(0x8f), 1.5 * toLinear(0x99)],
};

/** The colour of a matt surface of colour `base` facing `normal` under `light`. */
export function lit(base: Rgb, normal: V3, light: Light): Rgb {
  const sun = Math.max(0, normal[0] * light.sun[0] + normal[1] * light.sun[1] + normal[2] * light.sun[2]) * light.sunStrength;
  const up = normal[1] * 0.5 + 0.5;
  const out: Rgb = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    const ambient = (light.ground[c] as number) * (1 - up) + (light.sky[c] as number) * up;
    out[c] = toSrgb((toLinear(base[c] as number) * (sun + ambient)) / Math.PI);
  }
  return out;
}

/** The box a part is drawn as: its centre and three half-edges. A rod becomes a thin square bar. */
export function partBox(part: Part): { centre: V3; half: [V3, V3, V3] } {
  if (part.shape === 'box') {
    return { centre: part.center, half: [[part.size[0] / 2, 0, 0], [0, part.size[1] / 2, 0], [0, 0, part.size[2] / 2]] };
  }
  const { from, to, radius } = part;
  const d: V3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const length = Math.hypot(d[0], d[1], d[2]) || 1e-6;
  const axis: V3 = [d[0] / length, d[1] / length, d[2] / length];
  // Any direction not along the rod will do to start the two sideways edges from.
  const seed: V3 = Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  const a = unit([axis[1] * seed[2] - axis[2] * seed[1], axis[2] * seed[0] - axis[0] * seed[2], axis[0] * seed[1] - axis[1] * seed[0]]);
  const b: V3 = [axis[1] * a[2] - axis[2] * a[1], axis[2] * a[0] - axis[0] * a[2], axis[0] * a[1] - axis[1] * a[0]];
  return {
    centre: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2],
    half: [[d[0] / 2, d[1] / 2, d[2] / 2], [a[0] * radius, a[1] * radius, a[2] * radius], [b[0] * radius, b[1] * radius, b[2] * radius]],
  };
}

/** Picks the base colour of one piece of one element. */
export type ColourFor = (el: BuildingElement, role: PartRole) => Rgb;

const KIND_RGB = Object.fromEntries(Object.entries(KIND_COLOUR).map(([kind, hex]) => [kind, hexRgb(hex)])) as Record<BuildingElement['kind'], Rgb>;

/** One flat colour per kind of element, as in the browser's design picture. */
export const designColour: ColourFor = (el) => KIND_RGB[el.kind];

/**
 * Draw every element into the frame. Element `i` of the list is written to the ID layer as
 * `i + 1`, the numbering `chooseMarks` expects. With `colourFor`, faces are also shaded.
 */
export function drawElements(frame: Frame, camera: Camera, elements: readonly BuildingElement[], colourFor?: ColourFor, light: Light = DESIGN_LIGHT) {
  elements.forEach((el, i) => {
    for (const part of partsOf(el)) {
      const { centre, half } = partBox(part);
      const base = colourFor?.(el, part.role);
      drawBox(frame, camera, centre, half, i + 1, base ? (normal) => lit(base, normal, light) : undefined);
    }
  });
}

/**
 * Which elements the camera sees and where: the ID pass. One sample per pixel, no smoothing,
 * read with the same `readIds` the browser uses on its WebGL ID buffer.
 */
export function seeElements(elements: readonly BuildingElement[], camera: Camera): Map<number, Seen> {
  if (elements.length > 65535) throw new RangeError('The ID buffer numbers at most 65535 elements.');
  const frame = new Frame(camera.width, camera.height, { ids: true, coverage: true });
  drawElements(frame, camera, elements);
  const ids = frame.ids as Uint16Array;
  // `readIds` takes what WebGL hands back: RGBA bytes, bottom row first, the id in red and green.
  const { width, height } = camera;
  const bytes = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const row = (height - 1 - y) * width;
    for (let x = 0; x < width; x++) {
      const id = ids[y * width + x] as number;
      if (id === 0) continue;
      bytes[(row + x) * 4] = id & 255;
      bytes[(row + x) * 4 + 1] = id >> 8;
    }
  }
  const seen = readIds(bytes, width, height);
  // How much of each element would show with nothing in front of it, for telling the hidden from the seen.
  for (const [id, s] of seen) s.whole = frame.whole?.[id] ?? s.pixels;
  return seen;
}

/** The paper the design is drawn on and the ground it stands on, as in the browser. */
export const PAPER: Rgb = [0xf3, 0xef, 0xe6];
export const DESIGN_GROUND: Rgb = [0xe6, 0xe0, 0xd2];

/**
 * The design as a picture from this camera: every element in its kind's colour, lit from one
 * side so its faces read, on a pale ground. Returned as RGB bytes, top row first. Drawn at
 * `supersample` times the size and averaged down to smooth the edges.
 */
export function drawDesign(elements: readonly BuildingElement[], camera: Camera, supersample = 2): Uint8Array {
  const big = scaleCamera(camera, supersample);
  const frame = new Frame(big.width, big.height, { rgb: true });
  frame.fill(PAPER);
  drawRectangle(frame, big, [-150, -0.02, -150], [300, 0, 0], [0, 0, 300], 0, DESIGN_GROUND);
  drawElements(frame, big, elements, designColour);
  return downsample(frame.rgb as Uint8Array, big.width, big.height, supersample);
}
