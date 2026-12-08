import { createHash } from 'node:crypto';
import sharp, { type Metadata } from 'sharp';
import { MAX_IMAGE_BYTES, MAX_IMAGE_PIXELS } from '../shared/api.js';
import type { Box } from '../shared/findings.js';

export class ImageError extends Error {}

export interface Picture {
  /** JPEG bytes, as sent to the model and stored. */
  jpeg: Buffer;
  width: number;
  height: number;
  sha256: string;
}

/** Check an upload is a real picture within the limits, and hand it back as a JPEG. */
export async function readPicture(bytes: Buffer, what: string): Promise<Picture> {
  if (bytes.length === 0) throw new ImageError(`The ${what} is empty.`);
  if (bytes.length > MAX_IMAGE_BYTES) throw new ImageError(`The ${what} is larger than 4 MB.`);
  let meta: Metadata;
  try {
    meta = await sharp(bytes, { limitInputPixels: MAX_IMAGE_PIXELS }).metadata();
  } catch {
    throw new ImageError(`The ${what} is not a picture we can read, or is larger than 4 megapixels.`);
  }
  if (!meta.width || !meta.height || !['jpeg', 'png', 'webp'].includes(meta.format ?? '')) {
    throw new ImageError(`The ${what} must be a JPEG, PNG or WebP picture.`);
  }
  if (meta.width * meta.height > MAX_IMAGE_PIXELS) throw new ImageError(`The ${what} is larger than 4 megapixels.`);
  // Re-encoding drops EXIF (location, device) and anything hidden after the image data.
  const jpeg = await sharp(bytes, { limitInputPixels: MAX_IMAGE_PIXELS }).rotate().jpeg({ quality: 86 }).toBuffer();
  const out = await sharp(jpeg).metadata();
  return { jpeg, width: out.width ?? meta.width, height: out.height ?? meta.height, sha256: createHash('sha256').update(jpeg).digest('hex') };
}

const TILE = 384;
const GAP = 8;

/** Where a region of a picture lands inside a square tile when fitted whole and centred. */
function fit(picture: Picture, region: Box) {
  const left = Math.max(0, Math.floor(region[0] * picture.width));
  const top = Math.max(0, Math.floor(region[1] * picture.height));
  const width = Math.max(8, Math.min(picture.width - left, Math.ceil((region[2] - region[0]) * picture.width)));
  const height = Math.max(8, Math.min(picture.height - top, Math.ceil((region[3] - region[1]) * picture.height)));
  const scale = Math.min(TILE / width, TILE / height);
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  return { left, top, width, height, scale, w, h, ox: Math.floor((TILE - w) / 2), oy: Math.floor((TILE - h) / 2) };
}

async function tile(picture: Picture, region: Box, outline?: [number, number][]): Promise<Buffer> {
  const f = fit(picture, region);
  const cut = await sharp(picture.jpeg).extract({ left: f.left, top: f.top, width: f.width, height: f.height }).resize(f.w, f.h, { fit: 'fill' }).toBuffer();
  const layers: { input: Buffer; left: number; top: number }[] = [{ input: cut, left: f.ox, top: f.oy }];
  if (outline) {
    // The outline is drawn here, on this element's own tile, so no other element's outline is in the way.
    const points = outline
      .map(([x, y]) => `${((x * picture.width - f.left) * f.scale + f.ox).toFixed(1)},${((y * picture.height - f.top) * f.scale + f.oy).toFixed(1)}`)
      .join(' ');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE}" height="${TILE}"><polygon points="${points}" fill="none" stroke="#ffffff" stroke-width="5" stroke-linejoin="round" stroke-opacity="0.85"/><polygon points="${points}" fill="none" stroke="#e11d8f" stroke-width="2.5" stroke-linejoin="round"/></svg>`;
    layers.push({ input: Buffer.from(svg), left: 0, top: 0 });
  }
  return sharp({ create: { width: TILE, height: TILE, channels: 3, background: '#ffffff' } }).composite(layers).png().toBuffer();
}

/**
 * One element's comparison strip: three square tiles of the same patch of the view, side by
 * side. Left, the site as it stands. Middle, the design with the element outlined. Right, the
 * site with the same outline. `outline` is the element's design outline in fractions of the frame.
 */
export async function strip(photo: Picture, design: Picture, region: Box, outline: [number, number][]): Promise<Buffer> {
  const tiles = await Promise.all([tile(photo, region), tile(design, region, outline), tile(photo, region, outline)]);
  return sharp({ create: { width: TILE * 3 + GAP * 2, height: TILE, channels: 3, background: '#ffffff' } })
    .composite(tiles.map((input, i) => ({ input, left: i * (TILE + GAP), top: 0 })))
    .jpeg({ quality: 88 })
    .toBuffer();
}
