/** The part of the 1600 by 1200 picture the screen shows: the design mock's window (viewBox "150 40 1300 880"), which ends above the QR sheet. */
export const SCENE = { w: 1600, h: 1200, x: 150, y: 40, cw: 1300, ch: 880 } as const;

const two = (n: number) => Math.round(n * 100) / 100;

/** How the 4 to 3 picture is laid in a box so that the window SCENE covers the box (centred, as preserveAspectRatio "xMidYMid slice"): the picture's drawn size and where its top left corner stands, in CSS px, two decimals. */
export function sceneFit(boxW: number, boxH: number): { scale: number; width: number; height: number; left: number; top: number } {
  if (!(boxW > 0) || !(boxH > 0)) return { scale: 0, width: 0, height: 0, left: 0, top: 0 };
  const scale = Math.max(boxW / SCENE.cw, boxH / SCENE.ch);
  return {
    scale,
    width: two(SCENE.w * scale),
    height: two(SCENE.h * scale),
    left: two(boxW / 2 - (SCENE.x + SCENE.cw / 2) * scale),
    top: two(boxH / 2 - (SCENE.y + SCENE.ch / 2) * scale),
  };
}

/** One press of a turn key, or of an arrow key, in radians (the product's step of today). */
export const TURN_STEP = 0.08;

/** The one sway of the scene (M7): 4 degrees of yaw, from 500 to 2700 ms. */
export const SWAY = { startMs: 500, endMs: 2700, yaw: (4 * Math.PI) / 180 } as const;

/** The yaw added by the sway at `ms` after the scene was first drawn, in radians: 0 before 500 and from 2700; between them the picture goes left (the yaw falls to -SWAY.yaw at 30 % of the way), right (+SWAY.yaw at 72 %) and back to 0, each leg eased. */
export function swayYaw(ms: number): number {
  const u = (ms - SWAY.startMs) / (SWAY.endMs - SWAY.startMs);
  if (!(u > 0) || u >= 1) return 0;
  const e = (x: number) => x * x * (3 - 2 * x);
  if (u < 0.3) return -SWAY.yaw * e(u / 0.3);
  if (u < 0.72) return -SWAY.yaw + 2 * SWAY.yaw * e((u - 0.3) / 0.42);
  return SWAY.yaw * (1 - e((u - 0.72) / 0.28));
}
