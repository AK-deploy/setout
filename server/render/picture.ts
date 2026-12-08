import { createHash } from 'node:crypto';
import sharp from 'sharp';
import type { Picture } from '../images.js';

/** Encode RGB bytes (top row first) as the JPEG a check sends to the model and stores. */
export async function rgbToPicture(rgb: Uint8Array, width: number, height: number, quality = 88): Promise<Picture> {
  if (rgb.length !== width * height * 3) throw new RangeError('The pixel data does not match the picture size.');
  const jpeg = await sharp(Buffer.from(rgb.buffer, rgb.byteOffset, rgb.byteLength), { raw: { width, height, channels: 3 } })
    .jpeg({ quality, chromaSubsampling: '4:4:4' })
    .toBuffer();
  return { jpeg, width, height, sha256: createHash('sha256').update(jpeg).digest('hex') };
}
