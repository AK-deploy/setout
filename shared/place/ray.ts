import { type V3, mulVec, transpose3 } from '../pose/linalg.js';
import type { Pt } from '../pose/pose.js';
import type { PlaceCamera } from './flat.js';

/** A half line in model metres: where it starts and which way it goes (unit length). y is up. */
export interface Ray {
  origin: V3;
  dir: V3;
}

/**
 * The ray through a pixel of the picture the camera describes. The origin is the camera's
 * position, minus r-transpose times t; the direction is r-transpose times the pixel's
 * direction in camera axes, made unit length.
 */
export function aimRay(camera: PlaceCamera, aim: Pt): Ray {
  const rt = transpose3(camera.r);
  const c = mulVec(rt, camera.t);
  const origin: V3 = [-c[0], -c[1], -c[2]];
  const d = mulVec(rt, [(aim[0] - camera.cx) / camera.f, (aim[1] - camera.cy) / camera.f, 1]);
  const len = Math.hypot(d[0], d[1], d[2]);
  return { origin, dir: [d[0] / len, d[1] / len, d[2] / len] };
}

/**
 * Where the ray meets the horizontal plane at height `y`. Undefined when the ray does not go
 * down to it: it climbs or runs level, or the plane lies behind the camera.
 */
export function hitLevel(ray: Ray, y: number): { x: number; z: number } | undefined {
  if (ray.dir[1] > -1e-9) return undefined;
  const s = (y - ray.origin[1]) / ray.dir[1];
  if (!(s >= 0)) return undefined;
  return { x: ray.origin[0] + s * ray.dir[0], z: ray.origin[2] + s * ray.dir[2] };
}

/** The angle of the ray below the horizontal, in degrees. 90 is straight down; negative is upward. */
export function rayElevationDeg(ray: Ray): number {
  return (Math.atan2(-ray.dir[1], Math.hypot(ray.dir[0], ray.dir[2])) * 180) / Math.PI;
}
