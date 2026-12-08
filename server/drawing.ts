import sharp from 'sharp';
import type { Usage } from '../shared/api.js';
import { type DrawingReading, readDrawing } from '../shared/reading.js';
import type { Provider } from './ai/provider.js';
import { TEXT_SCHEMAS } from './ai/schemas.js';
import { ImageError } from './images.js';
import { DRAWING_SYSTEM } from './prompts.js';

export const MAX_DRAWING_BYTES = 10 * 1024 * 1024;
const MAX_PIXELS = 60_000_000;
const LONG_SIDE = 3000;

/**
 * Make an upload safe to send on: a PDF goes as it is, a picture is re-encoded (which drops
 * its EXIF) and brought down to a size the model reads well.
 */
export async function prepareDrawing(bytes: Buffer): Promise<{ mimeType: string; data: Buffer; kind: 'pdf' | 'picture' }> {
  if (bytes.length === 0) throw new ImageError('The drawing file is empty.');
  if (bytes.length > MAX_DRAWING_BYTES) throw new ImageError('The drawing file is larger than 10 MB.');
  if (bytes.subarray(0, 5).toString('latin1') === '%PDF-') return { mimeType: 'application/pdf', data: bytes, kind: 'pdf' };
  try {
    const meta = await sharp(bytes, { limitInputPixels: MAX_PIXELS }).metadata();
    if (!meta.width || !meta.height || !['jpeg', 'png', 'webp'].includes(meta.format ?? '')) throw new Error('format');
    const data = await sharp(bytes, { limitInputPixels: MAX_PIXELS })
      .rotate()
      .resize({ width: LONG_SIDE, height: LONG_SIDE, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 90 })
      .toBuffer();
    return { mimeType: 'image/jpeg', data, kind: 'picture' };
  } catch {
    throw new ImageError('The drawing must be a PDF, or a JPEG, PNG or WebP picture.');
  }
}

export interface ReadResult {
  reading: DrawingReading;
  model: string;
  usage: Usage;
  seconds: number;
}

/** Have the model read a drawing, then let code decide what to believe. */
export async function readDrawingFile(provider: Provider, bytes: Buffer, signal: AbortSignal): Promise<ReadResult> {
  const file = await prepareDrawing(bytes);
  const started = Date.now();
  const reply = await provider.read(
    {
      system: DRAWING_SYSTEM,
      user: 'Read this drawing and report the column grid, the sizes and the grades, each with the text you read it from.',
      schema: TEXT_SCHEMAS.drawing,
      purpose: 'drawing_read',
      file,
    },
    signal,
  );
  return { reading: readDrawing(reply.raw), model: reply.model, usage: reply.usage, seconds: (Date.now() - started) / 1000 };
}
