/** The window a stored picture is shown through: pure arithmetic, no DOM. */

/** A point as fractions of the stored picture: x then y. */
export type Pt = [number, number];
/** A box [left, top, right, bottom] in image-display pixels. */
export type Box4 = [number, number, number, number];
/** The stored picture's own pixels. */
export interface PictureSize {
  width: number;
  height: number;
}
/** Where the picture sits in its frame: the picture drawn imgW x imgH, cut at left and top, shown w x height. */
export interface PicWindow {
  imgW: number;
  imgH: number;
  left: number;
  top: number;
  w: number;
  height: number;
}

/** The share of a 4:3 picture the upright cut shows: 900 of 1600. */
export const PHONE_WIDTH_SHARE = 0.5625;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/**
 * The window of a picture in a frame frameW wide and at most maxH tall, around the focus points
 * (fractions of the picture). A landscape picture may be cut to no less than minWidthShare of its width,
 * never cutting off a focus point (plus margin). No focus points: the picture's top left.
 * minH: a picture drawn lower than this is drawn larger to that height, so the window shows less of its width, centred on the focus as before.
 * bottom: the largest fraction of the picture's height the window may reach; with a height limit the picture is drawn larger so the window still fills it.
 */
export function cropWindow(
  picture: PictureSize,
  frameW: number,
  maxH: number | undefined,
  focus: readonly Pt[],
  opt: { minWidthShare?: number; margin?: number; minH?: number; bottom?: number } = {},
): PicWindow {
  const share = picture.width > picture.height ? clamp(opt.minWidthShare ?? 1, 0.1, 1) : 1;
  const xs = focus.map((p) => clamp(p[0], 0, 1));
  const ys = focus.map((p) => p[1]);
  const has = focus.length > 0;
  let widthShare = 1;
  if (has && share !== 1) {
    const span = Math.max(...xs) - Math.min(...xs) + 2 * (opt.margin ?? 0.04);
    widthShare = clamp(span, share, 1);
  }
  let imgW = frameW / widthShare;
  let imgH = (imgW * picture.height) / picture.width;
  if (opt.minH !== undefined && imgH < opt.minH) {
    imgH = opt.minH;
    imgW = (imgH * picture.width) / picture.height;
  }
  let height = Math.min(imgH, maxH ?? imgH);
  const bottom = opt.bottom !== undefined && opt.bottom < 1 ? opt.bottom : undefined;
  if (bottom !== undefined) {
    if (maxH === undefined) height = Math.min(height, imgH * bottom);
    else if (imgH * bottom < height) {
      imgH = height / bottom;
      imgW = (imgH * picture.width) / picture.height;
    }
  }
  const midX = has ? (Math.min(...xs) + Math.max(...xs)) / 2 : 0;
  const left = has ? Math.round(clamp(midX * imgW - frameW / 2, 0, imgW - frameW)) : 0;
  const midY = has ? (Math.min(...ys) + Math.max(...ys)) / 2 : 0;
  const lowest = Math.min(imgH - height, imgH * (bottom ?? 1) - height);
  const top = has ? Math.round(clamp(midY * imgH - height / 2, 0, lowest)) : 0;
  return { imgW, imgH, left, top, w: frameW, height };
}

/** A hull in fractions as the points string of an SVG polygon: "x,y x,y", one decimal each. */
export function hullPoints(hull: readonly Pt[], imgW: number, imgH: number): string {
  return hull.map((p) => `${(p[0] * imgW).toFixed(1)},${(p[1] * imgH).toFixed(1)}`).join(' ');
}
