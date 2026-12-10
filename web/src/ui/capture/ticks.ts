/**
 * Where the camera view's marks stand. Pure arithmetic, in CSS pixels of the view, so that a mark's
 * weight and arms hold at every size: a corner moves, its arms keep their length.
 */

/** Left, top, right, bottom, in CSS pixels of the view. */
export type Box4 = [number, number, number, number];

export const OPEN_SIDE = 134;
export const OPEN_ARM = 24;
export const CODE_ARM = 17;
export const CODE_GROW = 6;
export const BROKEN = { arm: 10, gap: 11, end: 31, over: 2 } as const;
export const EDGE = 24;

type Pt = [number, number];

/** The open ticks of a search: a square at the centre of the view. */
export function openBox(width: number, height: number): Box4 {
  const side = Math.min(OPEN_SIDE, Math.min(width, height) * 0.6);
  const left = (width - side) / 2;
  const top = (height - side) / 2;
  return [left, top, left + side, top + side];
}

/** The smallest box round the points, grown by `grow` on every side. */
export function boxOfPoints(points: readonly (readonly [number, number])[], grow = CODE_GROW): Box4 {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return [Math.min(...xs) - grow, Math.min(...ys) - grow, Math.max(...xs) + grow, Math.max(...ys) + grow];
}

export function centreOf(box: Box4): Pt {
  return [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2];
}

/** Top left, top right, bottom right, bottom left. */
export function cornersOf(box: Box4): [Pt, Pt, Pt, Pt] {
  return [
    [box[0], box[1]],
    [box[2], box[1]],
    [box[2], box[3]],
    [box[0], box[3]],
  ];
}

/** A box whose centre lies outside the view is moved so that its centre stands `EDGE` px inside the nearest edge: a code held out of view shows on which side it is. */
export function clampBox(box: Box4, width: number, height: number): Box4 {
  const [cx, cy] = centreOf(box);
  const nx = Math.min(Math.max(cx, EDGE), width - EDGE);
  const ny = Math.min(Math.max(cy, EDGE), height - EDGE);
  const dx = nx - cx;
  const dy = ny - cy;
  if (dx === 0 && dy === 0) return box;
  return [box[0] + dx, box[1] + dy, box[2] + dx, box[3] + dy];
}

type Corner = 0 | 1 | 2 | 3;

/** The L of corner i (0 top left, 1 top right, 2 bottom right, 3 bottom left), drawn with its corner at the origin and its arms pointing into the box. */
export function tickPath(i: Corner, arm: number): string {
  const sx = i === 0 || i === 3 ? 1 : -1;
  const sy = i < 2 ? 1 : -1;
  return `M0 ${sy * arm}V0H${sx * arm}`;
}

/** The same corner in broken line (the code is lost: broken means cannot tell): a short L and one dash on each arm. `over` lengthens every piece at both ends (the ink casing runs past its paper dash). */
export function brokenTickPath(i: Corner, over = 0): string {
  const sx = i === 0 || i === 3 ? 1 : -1;
  const sy = i < 2 ? 1 : -1;
  const a = BROKEN.arm;
  const g = BROKEN.gap;
  const n = BROKEN.end;
  const q = over;
  return `M0 ${sy * (a + q)}V0H${sx * (a + q)}M0 ${sy * (a + g - q)}V${sy * (n + q)}M${sx * (a + g - q)} 0H${sx * (n + q)}`;
}

const STATION_X = [64, 264] as const;

/** The two stations of the first-time step, as `CameraStations` lays them out: a box 16 px from each side and 20 px from the foot of the view, drawn from a 328 by 96 drawing with the stations at x 64 and 264, y 40. */
export function stationPlaces(width: number, height: number): { apex: [Pt, Pt]; centre: [Pt, Pt] } {
  const s = (width - 32) / 328;
  const top = height - 20 - 96 * s;
  const apex = (i: 0 | 1): Pt => [16 + STATION_X[i] * s, top + 14 * s - 8];
  const centre = (i: 0 | 1): Pt => [16 + STATION_X[i] * s, top + 44 * s];
  return { apex: [apex(0), apex(1)], centre: [centre(0), centre(1)] };
}
