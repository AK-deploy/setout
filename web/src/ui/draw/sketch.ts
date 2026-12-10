// The setting-out sketch of the unit start: pure arithmetic, no drawing. A port of `sketch` of the design's build/s6.mjs,
// in the product's own units: the printed page (297 by 210 mm) drawn 300 px wide from (14, 12) of a 360 by 384 drawing.

export const SK_W = 360;
export const SK_H = 384;
/** where the printed page stands in the drawing and how big it is drawn: 300 px for 297 mm */
export const SK_SHEET = { x: 14, y: 12, scale: 300 / 297 } as const;
/** how far a station stands from the code, in px */
export const SK_D = 156;
/** the angle of a station either side of the code's centre line, in degrees */
export const SK_ANG = 22;

export interface SketchGeometry {
  code: [number, number];
  s1: [number, number];
  s2: [number, number];
  phone1: { at: [number, number]; turn: number };
  phone2: { at: [number, number]; turn: number };
  lens1: [number, number];
  lens2: [number, number];
  arc: { r: number; from: [number, number]; to: [number, number] };
  arrow: { at: [number, number]; rotate: number };
  /** the degrees the walking phone turns about the code */
  walk: number;
  /** the lower left corner of the page, where the Print tab hangs */
  tab: { x: number; y: number };
}

const r1 = (v: number): number => Math.round(v * 10) / 10;
const rad = (d: number): number => (d * Math.PI) / 180;

/** The sketch for a sheet whose code has its middle at `codeCentreMm` on the page. */
export function sketchGeometry(codeCentreMm: [number, number]): SketchGeometry {
  const { x: sx, y: sy, scale } = SK_SHEET;
  const code: [number, number] = [r1(sx + codeCentreMm[0] * scale), r1(sy + codeCentreMm[1] * scale)];
  /** a point `r` from the code at angle `a` degrees from straight down, positive to the right */
  const at = (r: number, a: number): [number, number] => [r1(code[0] + r * Math.sin(rad(a))), r1(code[1] + r * Math.cos(rad(a)))];
  const s1 = at(SK_D, -SK_ANG);
  const s2 = at(SK_D, SK_ANG);
  const unit = (s: [number, number]): [number, number] => [(code[0] - s[0]) / SK_D, (code[1] - s[1]) / SK_D];
  const turn = (s: [number, number]): number => {
    const u = unit(s);
    return r1((Math.atan2(u[0], -u[1]) * 180) / Math.PI);
  };
  const along = (s: [number, number], d: number): [number, number] => {
    const u = unit(s);
    return [r1(s[0] + u[0] * d), r1(s[1] + u[1] * d)];
  };
  const lens = 46 + 25 - 4.5;
  const arcR = SK_D + 32;
  return {
    code,
    s1,
    s2,
    phone1: { at: along(s1, 46), turn: turn(s1) },
    phone2: { at: along(s2, 46), turn: turn(s2) },
    lens1: along(s1, lens),
    lens2: along(s2, lens),
    arc: { r: arcR, from: at(arcR, -SK_ANG + 3), to: at(arcR, SK_ANG - 8) },
    arrow: { at: at(arcR, SK_ANG - 3), rotate: -(SK_ANG - 3) },
    walk: -2 * SK_ANG,
    tab: { x: sx, y: r1(sy + 210 * scale) },
  };
}

/** The line from `from` towards `to` that stops `short` px before it; no shorter than nothing. */
export function sightLine(from: [number, number], to: [number, number], short = 16): { x1: number; y1: number; x2: number; y2: number } {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const len = Math.hypot(dx, dy);
  const use = Math.max(0, len - short);
  if (len === 0) return { x1: from[0], y1: from[1], x2: from[0], y2: from[1] };
  return { x1: from[0], y1: from[1], x2: from[0] + (dx / len) * use, y2: from[1] + (dy / len) * use };
}

/** The path of four corner ticks round a box. */
export function cornerTicks(x0: number, y0: number, x1: number, y1: number, arm: number): string {
  return `M${x0} ${y0 + arm}V${y0}h${arm}M${x1 - arm} ${y0}h${arm}v${arm}M${x1} ${y1 - arm}v${arm}h${-arm}M${x0 + arm} ${y1}h${-arm}v${-arm}`;
}
