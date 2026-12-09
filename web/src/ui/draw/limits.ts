import { LIMITS, pairOf, WORDS } from '../../../../shared/words';
import type { PictureScale } from './run';

export type LimitSource = 'upload' | 'live' | 'virtual';

type Say = (en: string, hi: string) => string;

export interface LimitInput {
  source: LimitSource;
  scale?: PictureScale;
  /** The distance to the code, in metres, when a live check carries it. */
  codeDistanceM?: number;
}

/**
 * The lines of the ink caption band under a picture. A placement figure is stated only when the check carries it:
 * an upload with its error, a live check with its code distance. A source with no figure (the virtual site) gets no line,
 * so no band is drawn.
 */
export function limitLines(input: LimitInput, t: Say): string[] {
  const lines: string[] = [];
  const { source, scale, codeDistanceM } = input;
  if (source === 'upload' && scale && typeof scale.errorCm === 'number') {
    lines.push(t(...LIMITS.outline(Math.round(scale.errorCm), Math.round(scale.atM))));
  } else if (source === 'live' && typeof codeDistanceM === 'number') {
    lines.push(t(...pairOf(WORDS.limitCode, { m: codeDistanceM.toFixed(1) })));
  }
  return lines;
}

/** The sentence under the ring's swatch: a virtual site says what the ring is; an upload with a placement error says the figure. */
export function ringCaption(source: LimitSource, scale: PictureScale | undefined, t: Say): string | undefined {
  if (source === 'virtual') return t(...pairOf(WORDS.ringCaptionSim));
  if (source !== 'upload' || !scale || typeof scale.errorCm !== 'number') return undefined;
  return t(...pairOf(WORDS.ringCaption, { cm: Math.round(scale.errorCm) }));
}
