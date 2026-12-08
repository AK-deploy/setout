/** The window of one finding's close-up in the stored picture: pure arithmetic, no DOM. */
import type { PicWindow, PictureSize } from './picture';

/**
 * The reach of the model's close look (server/verify.ts VIEWS.close): 2.4 times the box, at least 0.22 of the picture.
 * A person is shown at least the patch the model was shown.
 */
export const EVIDENCE_REACH = { scale: 2.4, min: 0.22 } as const;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/**
 * The window of the picture in a frame frameW x frameH around a box (fractions of the picture: left, top, right, bottom).
 * The patch the model saw fits the frame; the picture is never drawn smaller than the frame it must fill. The same inputs
 * give the same window, so the photograph and the design picture of one check register exactly.
 */
export function evidenceWindow(picture: PictureSize, box: readonly [number, number, number, number], frameW: number, frameH: number): PicWindow {
  const { scale, min } = EVIDENCE_REACH;
  const rw = Math.min(picture.width, Math.max(min * picture.width, (box[2] - box[0]) * picture.width * scale));
  const rh = Math.min(picture.height, Math.max(min * picture.height, (box[3] - box[1]) * picture.height * scale));
  const s = Math.max(Math.min(frameW / rw, frameH / rh), frameW / picture.width, frameH / picture.height);
  const imgW = picture.width * s;
  const imgH = picture.height * s;
  const cx = (box[0] + box[2]) / 2;
  const cy = (box[1] + box[3]) / 2;
  const left = Math.round(clamp(cx * imgW - frameW / 2, 0, imgW - frameW));
  const top = Math.round(clamp(cy * imgH - frameH / 2, 0, imgH - frameH));
  return { imgW, imgH, left, top, w: frameW, height: frameH };
}
