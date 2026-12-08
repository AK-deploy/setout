import { createHash } from 'node:crypto';
import sharp from 'sharp';
import type { Box } from '../../shared/findings.js';
import { resizedSize } from '../ai/tokens.js';
import { ImageError } from '../images.js';
import { MAX_PHOTO_PIXELS } from '../photo/locate.js';

/**
 * A photograph prepared for a plate read. `jpeg` is the picture the model sees and the one that
 * is stored: the model resizes a larger picture itself, and the boxes it reports come back in
 * the pixels of what it saw, so sending that size makes the two the same (shared/vision-coordinates.md
 * of the Claude API reference). `original` is the same upright picture at its own size, kept for
 * cropping the plate.
 */
export interface Still {
  jpeg: Buffer;
  width: number;
  height: number;
  sha256: string;
  original: Buffer;
  originalWidth: number;
  originalHeight: number;
}

const NOT_A_PICTURE = 'The photo is not a picture we can read.';

/** Upright (as place's decodePhoto reads it, so an aim point means the same in both), once at its own size and once at the size the model sees. */
export async function prepareStill(bytes: Buffer): Promise<Still> {
  try {
    const upright = () => sharp(bytes, { limitInputPixels: MAX_PHOTO_PIXELS }).rotate();
    const first = await upright().jpeg({ quality: 90 }).toBuffer({ resolveWithObject: true });
    const originalWidth = first.info.width;
    const originalHeight = first.info.height;
    const [width, height] = resizedSize(originalWidth, originalHeight);
    const jpeg = await upright().resize(width, height, { fit: 'fill' }).jpeg({ quality: 88 }).toBuffer();
    return {
      jpeg,
      width,
      height,
      sha256: createHash('sha256').update(jpeg).digest('hex'),
      original: first.data,
      originalWidth,
      originalHeight,
    };
  } catch {
    throw new ImageError(NOT_A_PICTURE);
  }
}

const GROW = 0.15;
const CROP_LONG_SIDE = 1600;

/** The plate cut from the full picture: the box (fractions) grown by 15% of its width and height on each side, clamped to the picture, at most 1600 px on its longer side. */
export async function cropPlate(still: Still, box: Box): Promise<Buffer> {
  const [l, t, r, b] = box;
  const growX = (r - l) * GROW;
  const growY = (b - t) * GROW;
  const left = Math.max(0, Math.round((l - growX) * still.originalWidth));
  const top = Math.max(0, Math.round((t - growY) * still.originalHeight));
  const right = Math.min(still.originalWidth, Math.round((r + growX) * still.originalWidth));
  const bottom = Math.min(still.originalHeight, Math.round((b + growY) * still.originalHeight));
  return sharp(still.original)
    .extract({ left, top, width: right - left, height: bottom - top })
    .resize({ width: CROP_LONG_SIDE, height: CROP_LONG_SIDE, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 88 })
    .toBuffer();
}
