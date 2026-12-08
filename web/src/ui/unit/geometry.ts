import type { Box } from '../../../../shared/findings';
import type { UnitCheck } from '../../../../shared/unit/types';
import type { PictureSize } from '../draw';

/** How far the plate's crop reaches past its box on each side, as a share of the box's width and height. */
const GROW = 0.15;

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** The box grown by 15% of its width and height on each side, clamped to the picture: the rule of the server's cropPlate. */
export function cropBox(plate: Box): Box {
  const [l, t, r, b] = plate;
  const gx = (r - l) * GROW;
  const gy = (b - t) * GROW;
  return [clamp01(l - gx), clamp01(t - gy), clamp01(r + gx), clamp01(b + gy)];
}

/** A box of the photo, in fractions of the photo, as fractions of the crop. */
export function inCrop(box: Box, crop: Box): Box {
  const w = crop[2] - crop[0];
  const h = crop[3] - crop[1];
  return [(box[0] - crop[0]) / w, (box[1] - crop[1]) / h, (box[2] - crop[0]) / w, (box[3] - crop[1]) / h];
}

/** The crop's pixel size, from the stored photo's size. Only the proportion of it is used to draw. */
export function cropSize(check: Pick<UnitCheck, 'width' | 'height'> & { plate: Pick<UnitCheck['plate'], 'box'> }): PictureSize {
  const box = check.plate.box;
  if (box === undefined) return { width: check.width, height: check.height };
  const c = cropBox(box);
  return { width: Math.round((c[2] - c[0]) * check.width), height: Math.round((c[3] - c[1]) * check.height) };
}

/** One cell per character, so two rows of cells line up by position. A code point is never split. */
export function cells(text: string): string[] {
  return [...text];
}
