import { pairOf, sentences, WORDS } from '../../../../shared/words';
import { perMetre } from './rings';

/** What a picture's scale is made of: the focal length in picture pixels, the distance it was judged at, and the placement error when the check carries it. */
export interface PictureScale {
  focalPx: number;
  atM: number;
  errorCm?: number;
}

export interface ScaleGeometry {
  lenM: number;
  barPx: number;
  stepPx: number;
  at: number;
  errorPx?: number;
  cm?: number;
}

const LENGTHS_M = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50] as const;

/** The bar is never wider than this share of the frame. */
const MAX_SHARE = 0.4;

/**
 * The scale bar: the largest of the round lengths whose bar fits in 40% of the frame, drawn at the scale of a picture
 * drawn imgW wide. The error block is there only when the check carries the figure.
 */
export function scaleBar(scale: PictureScale, pictureWidth: number, imgW: number, frameW: number): ScaleGeometry | undefined {
  const k = perMetre(scale, pictureWidth, imgW);
  if (!Number.isFinite(k) || k <= 0) return undefined;
  let lenM: number | undefined;
  for (const len of LENGTHS_M) if (len * k <= MAX_SHARE * frameW) lenM = len;
  if (lenM === undefined) return undefined;
  const barPx = lenM * k;
  const at = scale.atM >= 10 ? Math.round(scale.atM) : Math.round(scale.atM * 10) / 10;
  const geometry: ScaleGeometry = { lenM, barPx, stepPx: barPx / 10, at };
  if (typeof scale.errorCm === 'number') {
    geometry.errorPx = Math.max(2, (scale.errorCm / 100) * k);
    geometry.cm = Math.round(scale.errorCm);
  }
  return geometry;
}

export interface ScaleWords {
  len: string;
  err?: string;
  aria: string;
}

/** The words of the bar, from the fixed vocabulary. Without an error figure the label has no second sentence. */
export function scaleWords(geometry: ScaleGeometry, t: (en: string, hi: string) => string): ScaleWords {
  const vars = { len: geometry.lenM, at: geometry.at, ...(geometry.cm === undefined ? {} : { cm: geometry.cm }) };
  const len = t(...pairOf(WORDS.scaleLen, vars));
  if (geometry.cm === undefined) {
    const [en, hi] = pairOf(WORDS.scaleAria, vars);
    return { len, aria: t(sentences(en)[0] ?? en, sentences(hi)[0] ?? hi) };
  }
  return { len, err: t(...pairOf(WORDS.scaleErr, vars)), aria: t(...pairOf(WORDS.scaleAria, vars)) };
}
