import { pairOf, WORDS } from '../../../../shared/words';

export type ChainState = 'plain' | 'closed' | 'short' | 'over';

export interface ChainOptions {
  /** The drawing's width. Default 328. */
  width?: number;
  /** Name the bubbles A, B, C instead of 1, 2, 3. */
  letters?: boolean;
  /** Two figures this far apart are the same figure (the caller's rule, in the same unit as the bays). Default 0. */
  sameWithin?: number;
}

export interface ChainLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface ChainBubble {
  name: string;
  cx: number;
  cy: number;
  r: number;
}

export interface ChainFigure {
  x: number;
  y: number;
  text: string;
}

export interface ChainOverall {
  line: ChainLine;
  ticks: ChainLine[];
  figure: ChainFigure;
}

/** The open end of a chain: from min(sum, overall) to max(sum, overall), in the figures' own unit and on the drawing. */
export interface ChainGap {
  from: number;
  to: number;
  size: number;
  line: ChainLine;
  figure: { x: number; y: number; anchor: 'middle' | 'end' };
  /** The extra witness line at the overall figure. */
  witness: ChainLine;
}

export interface ChainGeometry {
  state: ChainState;
  width: number;
  height: number;
  bays: number[];
  overall?: number;
  bubbles: ChainBubble[];
  /** One under each bubble, down to 6 px below the chain. */
  witnesses: ChainLine[];
  /** 45 degree, 4 px each way, at every bubble's line. */
  ticks: ChainLine[];
  /** The chain's own line. */
  line: ChainLine;
  figures: ChainFigure[];
  total?: ChainOverall;
  gap?: ChainGap;
}

const PAD = 14;
const BUBBLE_Y = 13;
const BUBBLE_R = 11;
const OVERALL_Y = 46;
const CHAIN_Y_WITH_OVERALL = 76;
const CHAIN_Y_PLAIN = 48;
const TICK = 4;

const r1 = (v: number): number => Math.round(v * 10) / 10;
const clean = (v: number): number => Math.round(v * 1e6) / 1e6;

/**
 * The bays as a chain of dimensions. With an overall figure it closes against it, or stands open with the gap.
 * The overall is a number or absent: it is never read out of a sentence here.
 */
export function dimensionChain(bays: readonly number[], overall?: number, options: ChainOptions = {}): ChainGeometry {
  const { width = 328, letters = false, sameWithin = 0 } = options;
  if (bays.some((b) => !Number.isFinite(b) || b < 0)) throw new RangeError('every bay is a number of zero or more');
  if (overall !== undefined && (!Number.isFinite(overall) || overall < 0)) throw new RangeError('the overall is a number of zero or more');
  if (!Number.isFinite(width) || width <= 2 * PAD) throw new RangeError('the chain is wider than its padding');

  const sum = clean(bays.reduce((a, b) => a + b, 0));
  const hasOverall = overall !== undefined;
  const span = Math.max(sum, overall ?? 0) || 1;
  const k = (width - 2 * PAD) / span;
  const X = (mm: number): number => r1(PAD + mm * k);
  const yC = hasOverall ? CHAIN_Y_WITH_OVERALL : CHAIN_Y_PLAIN;
  const line = (x1: number, y1: number, x2: number, y2: number): ChainLine => ({ x1: r1(x1), y1, x2: r1(x2), y2 });
  const tick = (x: number, y: number): ChainLine => line(x - TICK, y + TICK, x + TICK, y - TICK);
  const name = (i: number): string => (letters ? String.fromCharCode(65 + i) : String(i + 1));

  let state: ChainState = 'plain';
  if (hasOverall) state = Math.abs(sum - overall) <= sameWithin ? 'closed' : sum < overall ? 'short' : 'over';

  const bubbles: ChainBubble[] = [];
  const witnesses: ChainLine[] = [];
  const ticks: ChainLine[] = [];
  let at = 0;
  [0, ...bays.map((b) => (at += b))].forEach((mm, i) => {
    const x = X(mm);
    bubbles.push({ name: name(i), cx: x, cy: BUBBLE_Y, r: BUBBLE_R });
    witnesses.push(line(x, BUBBLE_Y + BUBBLE_R, x, yC + 6));
    ticks.push(tick(x, yC));
  });

  const figures: ChainFigure[] = [];
  at = 0;
  for (const b of bays) {
    figures.push({ x: X(at + b / 2), y: yC - 6, text: String(b) });
    at += b;
  }

  const geometry: ChainGeometry = {
    state,
    width,
    height: yC + 9,
    bays: [...bays],
    bubbles,
    witnesses,
    ticks,
    line: line(X(0), yC, X(sum), yC),
    figures,
  };

  if (hasOverall) {
    geometry.overall = overall;
    geometry.total = {
      line: line(X(0), OVERALL_Y, X(overall), OVERALL_Y),
      ticks: [tick(X(0), OVERALL_Y), tick(X(overall), OVERALL_Y)],
      figure: { x: X(overall / 2), y: OVERALL_Y - 6, text: String(overall) },
    };
    if (state === 'short' || state === 'over') {
      const from = Math.min(sum, overall);
      const to = Math.max(sum, overall);
      const narrow = X(to) - X(from) < 104;
      geometry.gap = {
        from,
        to,
        size: clean(to - from),
        line: line(X(from), yC, X(to), yC),
        figure: narrow ? { x: X(to), y: yC + 24, anchor: 'end' } : { x: X((from + to) / 2), y: yC - 6, anchor: 'middle' },
        witness: line(X(overall), OVERALL_Y - 8, X(overall), yC + 6),
      };
      if (narrow) geometry.height = yC + 30;
    }
  }
  return geometry;
}

export interface ChainWords {
  /** The gap's label; there only for an open chain. */
  gap?: string;
  aria: string;
}

/** The words of the chain, from the fixed vocabulary. */
export function chainWords(geometry: ChainGeometry, t: (en: string, hi: string) => string): ChainWords {
  const bays = geometry.bays.join(', ');
  const aria = t(...pairOf(WORDS.chainAria, { bays }));
  const words: ChainWords = { aria };
  if (geometry.overall !== undefined) {
    words.aria = `${aria}, ${t(...pairOf(WORDS.chainOverall, { n: geometry.overall }))}`;
  }
  if (geometry.gap) {
    words.gap = t(...pairOf(geometry.state === 'short' ? WORDS.chainShort : WORDS.chainOver, { n: geometry.gap.size }));
  }
  return words;
}
