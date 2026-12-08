import sharp from 'sharp';

/** Python's round(): exact halves go to the even neighbour, as the API does. */
function roundHalfEven(x: number): number {
  const floor = Math.floor(x);
  const diff = x - floor;
  if (diff < 0.5) return floor;
  if (diff > 0.5) return floor + 1;
  return floor % 2 === 0 ? floor : floor + 1;
}

/**
 * The size Claude resizes a picture to, before padding. Ported from
 * shared/vision-coordinates.md of the Claude API reference.
 */
export function resizedSize(width: number, height: number, maxEdge = 2576, maxTokens = 4784): [number, number] {
  const fits = (w: number, h: number): boolean =>
    Math.ceil(w / 28) * 28 <= maxEdge && Math.ceil(h / 28) * 28 <= maxEdge && Math.ceil(w / 28) * Math.ceil(h / 28) <= maxTokens;
  if (fits(width, height)) return [width, height];
  if (height > width) {
    const [h, w] = resizedSize(height, width, maxEdge, maxTokens);
    return [w, h];
  }
  const aspect = width / height;
  let lo = 1; // always fits
  let hi = width; // never fits
  while (lo + 1 < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (fits(mid, Math.max(roundHalfEven(mid / aspect), 1))) lo = mid;
    else hi = mid;
  }
  return [lo, Math.max(roundHalfEven(lo / aspect), 1)];
}

/** The tokens a picture costs: 28 px squares of the resized size. */
export function visualTokens(width: number, height: number): number {
  const [w, h] = resizedSize(width, height);
  return Math.ceil(w / 28) * Math.ceil(h / 28);
}

export async function imageTokens(picture: Buffer): Promise<number> {
  const { width, height } = await sharp(picture).metadata();
  if (!width || !height) throw new Error('The picture has no readable size.');
  return visualTokens(width, height);
}

/** An upper bound on the tokens of some text: a token is never shorter than a byte. */
export function textTokenBound(...texts: string[]): number {
  return texts.reduce((sum, text) => sum + Buffer.byteLength(text, 'utf8'), 0);
}
