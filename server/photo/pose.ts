import { type Mat3, type V3, mul3, mulVec, rodrigues, rotationAngle } from '../../shared/pose/linalg.js';
import { type Corners, type Intrinsics, type Pose, type Pt, project, refinePose, reprojectionError, solvePose } from '../../shared/pose/pose.js';
import { cameraElevationDeg, flatCamera, flatFrame, modelToSheet } from '../../shared/place/flat.js';
import type { Anchor, Project } from '../../shared/types.js';
import type { Camera } from '../render/raster.js';
import { focalPixelsFrom35 } from './exif.js';

/**
 * From the corners of a sheet's code in a photograph to the camera that took it, in the
 * model's own coordinates, and how far that camera can be trusted.
 */

export type FocalSource = 'exif' | 'caller' | 'default';

/** Focal length as a share of the frame's longer side when nothing better is known: a phone's main camera, as in the web app. */
export const DEFAULT_FOCAL = 0.78;

/**
 * The camera's focal length in pixels, from the best source there is: the photo's own EXIF
 * (35 mm equivalent), else a field of view the caller states, else the usual phone lens.
 * Only the first is a measurement. A wrong focal length moves the camera along its line of
 * sight to the sheet, which scales everything far from the sheet about it: 10% off in focal
 * length is roughly 10% off in the size of the building as drawn.
 */
export function chooseFocal(width: number, height: number, exif35: number | undefined, horizontalFovDeg: number | undefined): { f: number; source: FocalSource } {
  // Outside this range the field is junk or not a lens anyone photographs a site with.
  if (exif35 !== undefined && exif35 >= 8 && exif35 <= 400) return { f: focalPixelsFrom35(exif35, width, height), source: 'exif' };
  if (horizontalFovDeg !== undefined && horizontalFovDeg >= 10 && horizontalFovDeg <= 140) {
    return { f: width / 2 / Math.tan((horizontalFovDeg * Math.PI) / 360), source: 'caller' };
  }
  return { f: DEFAULT_FOCAL * Math.max(width, height), source: 'default' };
}

/** Mean length of the code's four sides in the picture, pixels. */
export function codeSidePx(corners: Corners): number {
  const d = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  return (d(corners[0], corners[1]) + d(corners[1], corners[2]) + d(corners[2], corners[3]) + d(corners[3], corners[0])) / 4;
}

/**
 * The other tilt that explains a flat square almost as well: the sheet's facing direction
 * mirrored about the line of sight. A half turn about the line of sight mirrors the facing
 * direction; a half turn about the sheet's own normal first keeps the code the right way up.
 */
function mirrorTilt(pose: Pose): Pose {
  const d = Math.hypot(pose.t[0], pose.t[1], pose.t[2]) || 1;
  const sight: V3 = [pose.t[0] / d, pose.t[1] / d, pose.t[2] / d];
  const half = rodrigues([sight[0] * Math.PI, sight[1] * Math.PI, sight[2] * Math.PI]);
  const spin: Mat3 = [-1, 0, 0, 0, -1, 0, 0, 0, 1];
  return { r: mul3(half, mul3(pose.r, spin)), t: pose.t };
}

export interface CodePose {
  pose: Pose;
  /** RMS reprojection error of the four corners, pixels. */
  error: number;
  /** The mirror tilt, when it is a different answer that also fits. */
  other?: { pose: Pose; error: number };
}

/** Solve the pose of the code and look for the mirror answer, so the caller can see when two poses compete. */
export function solveCode(corners: Corners, k: Intrinsics, size: number): CodePose | undefined {
  const solved = solvePose(corners, k, size);
  if (!solved) return undefined;
  const mirrored = refinePose(mirrorTilt(solved.pose), corners, k, size, 30);
  const mirroredError = reprojectionError(mirrored, k, corners, size);
  const distinct = Number.isFinite(mirroredError) && mirrored.t[2] > 0 && rotationAngle(solved.pose.r, mirrored.r) > (1 * Math.PI) / 180;
  if (!distinct) return { pose: solved.pose, error: solved.error };
  const a = { pose: solved.pose, error: solved.error };
  const b = { pose: mirrored, error: mirroredError };
  return a.error <= b.error ? { ...a, other: b } : { ...b, other: a };
}

/** What a sheet's lie decides here: the frame it is laid out in and the rule that stands behind its pose. */
export type SheetLie = 'upright' | 'flat';

export function sheetLie(anchor: Anchor): SheetLie {
  return anchor.kind === 'upright' ? 'upright' : 'flat';
}

/**
 * Model coordinates to the code's own frame for an UPRIGHT sheet only: x to the reader's
 * right, y up, z out of the paper. A sheet that lies flat is laid out by `flatFrame`
 * (shared/place/flat.ts), which needs the project; this function does not know it.
 */
export function anchorFrame(anchor: Anchor): { r: Mat3; origin: V3 } {
  const c = Math.cos(anchor.yaw);
  const s = Math.sin(anchor.yaw);
  // Rows are the code's axes written in model coordinates.
  return { r: [c, 0, -s, 0, 1, 0, s, 0, c], origin: anchor.position };
}

/**
 * The camera in model coordinates, given the code's pose in the camera. A model point X sits at
 * B·(X − p) in the code's frame (B's rows are the code's axes, p its centre), and the pose
 * takes that to R·B·(X − p) + t: so the camera's rotation is R·B and its offset t − R·B·p.
 */
export function modelCamera(anchor: Anchor, pose: Pose, k: Intrinsics, width: number, height: number, project?: Project): Camera {
  if (sheetLie(anchor) === 'flat') {
    if (!project) throw new Error('A flat sheet needs its project to be laid out.');
    return { ...flatCamera(flatFrame(anchor, project), pose, k), width, height };
  }
  const frame = anchorFrame(anchor);
  const r = mul3(pose.r, frame.r);
  const rp = mulVec(r, frame.origin);
  return { r, t: [pose.t[0] - rp[0], pose.t[1] - rp[1], pose.t[2] - rp[2]], f: k.f, cx: k.cx, cy: k.cy, width, height };
}

/** A model point in the code's frame: metres of the sheet's own size for an upright sheet (life size), metres on the paper for a flat one (which needs its project). */
export function toCodeFrame(anchor: Anchor, p: V3, project?: Project): V3 {
  if (sheetLie(anchor) === 'flat') {
    if (!project) throw new Error('A flat sheet needs its project to be laid out.');
    return modelToSheet(flatFrame(anchor, project), p);
  }
  const frame = anchorFrame(anchor);
  return mulVec(frame.r, [p[0] - frame.origin[0], p[1] - frame.origin[1], p[2] - frame.origin[2]]);
}

/** How far the sheet leans in the picture, degrees: the angle of its "up" from the picture's "up", positive to the right. A camera tipped clockwise makes it negative. */
export function rollDeg(pose: Pose): number {
  // The code's y axis (world up for an upright sheet) in the camera frame, where y points down.
  return (Math.atan2(pose.r[1], -pose.r[4]) * 180) / Math.PI;
}

/**
 * How far the drawn outlines are expected to be from the truth at given points, in pixels, if
 * each corner coordinate of the code is wrong by `sigma` pixels (independently, one standard
 * deviation). Each coordinate is nudged by sigma in turn, the pose re-solved, and the points
 * re-projected; the shifts add in quadrature. This is ordinary first-order error propagation,
 * done numerically. `points` are in the code's frame.
 */
export function outlineSpread(pose: Pose, k: Intrinsics, corners: Corners, size: number, points: readonly V3[], sigma: number): number[] {
  const base = points.map((p) => project(pose, k, p));
  const sums = new Array<number>(points.length).fill(0);
  for (let c = 0; c < 8; c++) {
    const nudged = corners.map((p) => [...p]) as Corners;
    const point = nudged[c >> 1] as Pt;
    point[c & 1] = (point[c & 1] as number) + sigma;
    const moved = refinePose(pose, nudged, k, size, 20);
    points.forEach((p, i) => {
      const [u, v] = project(moved, k, p);
      const b = base[i] as Pt;
      sums[i] = (sums[i] as number) + (u - b[0]) ** 2 + (v - b[1]) ** 2;
    });
  }
  return sums.map(Math.sqrt);
}

/*
 * When a pose is refused. The numbers come from a noise experiment in the manner of
 * `web/src/pose/pose.test.ts`, repeated in `server/photo/pose.test.ts`. A 160 mm code stands
 * between the camera and a building 20 m away; the camera is 0.2 m above the code's centre and
 * looks up at the building over it, as at the demo's standing positions. Its focal length is
 * 0.78 of the frame's width. The code's corners are disturbed by Gaussian noise, 400 trials a
 * case, and what is measured is how far a point of the building is drawn from its true place.
 *
 *   photo     camera to sheet            code     corner    building drawn off by
 *   width                                side     noise     median / 95th percentile
 *   1600 px   1.0 m, square in front     207 px   0.15 px    9 cm /  20 cm
 *   1600 px   1.5 m, square in front     137 px   0.15 px   21 cm /  45 cm
 *   1600 px   2.0 m, square in front     102 px   0.15 px   38 cm /  80 cm   (9% of trials: two poses fit)
 *   1600 px   2.5 m, square in front      82 px   0.15 px   64 cm / 3.1 m    (30%: two poses fit)
 *   1600 px   1.5 m, 0.75 m to one side  132 px   0.15 px    6 cm /  12 cm
 *   1600 px   2.5 m, 1.25 m to one side   77 px   0.15 px   12 cm /  24 cm
 *   4000 px   1.5 m, square in front     342 px   0.15 px    8 cm /  18 cm
 *   4000 px   2.5 m, square in front     204 px   0.15 px   25 cm /  48 cm
 *   1600 px   1.5 m, square in front     137 px   0.05 px    7 cm /  15 cm
 *   1600 px   1.5 m, square in front     137 px   0.30 px   42 cm /  99 cm
 *
 * The sheet's tilt is read from how much nearer one of its edges looks than the other, a
 * difference of a pixel or two, so square in front the error at the building is the corner
 * noise multiplied by about (distance / code side)²: 88 times at 1.5 m. From a step to one
 * side the sheet is foreshortened, its tilt shows in its width, and the error falls to a
 * third. Four rules follow.
 *
 * 1. Corner noise is what matters, which is why the corners are refined against the whole
 *    pattern (`refine.ts`) before the pose is solved. On clean synthetic photos that locates
 *    them to 0.01–0.04 px, and on blurred, noisy ones to within 0.15 px. Nobody has measured
 *    it on real photographs for us, so the spread reported to the caller assumes
 *    ASSUMED_CORNER_NOISE, 0.15 px, the worst of those: tens of centimetres at a building
 *    20 m away, as the table shows. A sheet that leans or curls adds to that and is not
 *    counted.
 *
 * 2. A pose is refused when, at that noise, the outlines of the elements to be judged are
 *    expected to be off by more than MAX_OUTLINE_SPREAD_M (one standard deviation, worked out
 *    for the photo in hand by `outlineSpread`). 0.3 m is the width of a column or a beam: past
 *    it an outline no longer overlaps the member it is for, and the comparison means nothing.
 *    In the table this passes a 1600 px photo from 1.5 m and refuses one from 2 m.
 *
 * 3. A flat square far away fits two tilts, mirror images about the line of sight, and noise
 *    can make the wrong one fit as well as the right one: the "two poses" trials above. Noise
 *    alone gives reprojection errors up to 0.25 px (99th percentile at 0.15 px corner noise)
 *    and 0.5 px (at 0.3 px). So when the mirror tilt fits to within MIN_MIRROR_ERROR_PX, or
 *    less than twice as badly as the tilt chosen, the two cannot be told apart and the pose
 *    is refused, unless only one of them has the camera upright.
 *
 * 4. Four exact corners of a true square fit a pose with no error; with corner noise e the
 *    RMS error is about 0.6 e (eight measurements, six unknowns). An error well above that
 *    says the four points are not a flat square seen through this lens: a creased or curled
 *    sheet, or a misread code. The limit is MAX_REPROJECTION_PX plus MAX_REPROJECTION_SHARE of
 *    the code's side, the second term because a larger code shows the same curl as more pixels.
 *
 * What the fit cannot do is vouch for the focal length. With a focal length 20% too short and
 * the sheet seen 30° off square from 1.5 m, the reprojection error is only 0.36 px, inside the
 * noise, while a point 15 m behind the sheet is drawn 180 px from its place. That is why the
 * result says where the focal length came from.
 *
 * A sheet that lies flat.
 *
 * Simulated with this solver on 8 Dec 2026: a 60 mm code flat on a table, 1,500 views a row,
 * the camera aimed midway between the code and a point 40 mm above the table. A pinhole camera
 * and flat paper: a best case, not a measurement. How far that point is put from its true place
 * on the table, median / 95th / 99th percentile: 4000 px still, 0.6 m away, 35° to 65° above
 * the table, point 210 mm from the code, 0.15 px corner noise: 0.2 / 0.3 / 0.5 mm. The same at
 * 1600 px: 0.4 / 0.9 / 1.3 mm. 1600 px with unrefined corners (0.7 px): 1.8 / 4.3 / 5.5 mm, and
 * 43 of 1,500 refused (33 poor fit, 10 two poses). A view 12° to 25° above the table: 0.2 / 0.7 /
 * 0.9 mm, so a low view does not spoil the pose; it spoils the height at which the aim ray is
 * met, which the place margin carries. A focal length 8% wrong: 2.4 / 5.1 / 6.0 mm, not seen by
 * the fit. The error divided by the spread predicted from the photo in hand is 1.9 at the 95th
 * percentile and 2.5 at the 99th. Choosing between two tilts by which one has the table's up
 * pointing up in the picture was tried and dropped: with 0.7 px noise it turned 10 refusals
 * into 12 more gross errors.
 *
 * So the flat rule has no roll limit and never chooses between two tilts: when both fit the
 * pose is refused, and the camera must look down on the sheet, at least MIN_FLAT_ELEVATION_DEG
 * above its plane.
 *
 * MIN_CODE_PX is a floor under all of this: at about 2 pixels a module the decoder's corners
 * and our refinement are both unreliable, whatever the arithmetic says.
 */
export const ASSUMED_CORNER_NOISE = 0.15;
/**
 * The corner noise assumed when the pattern could not be fitted and the decoder's own corners
 * are all there is: on synthetic photos those were 0.2 to 0.7 px out when sharp, and worse
 * when soft. Few poses survive this, which is the intent.
 */
export const UNREFINED_CORNER_NOISE = 0.7;
export const MAX_OUTLINE_SPREAD_M = 0.3;
export const MIN_MIRROR_ERROR_PX = 0.6;
export const MAX_REPROJECTION_PX = 0.5;
export const MAX_REPROJECTION_SHARE = 0.004;
export const MIN_CODE_PX = 56;
/** A hand-held photo of a plumb sheet shows it upright to within this, degrees, once EXIF rotation is applied. */
export const MAX_ROLL_DEG = 30;
/** A sheet that lies flat is only trusted when the camera looks down on it from at least this far above its plane, degrees. */
export const MIN_FLAT_ELEVATION_DEG = 20;

export type PoseRefusal = 'code_too_small' | 'poor_fit' | 'two_poses' | 'tilted' | 'no_solution' | 'too_uncertain' | 'too_low';

export interface TrustedPose {
  pose: Pose;
  error: number;
  sidePx: number;
}

/**
 * Solve the code's pose and decide whether to stand behind it. Returns the reason when not.
 * Nothing here adjusts the pose towards what "should" be true: a photo carries no gravity
 * reading, so the sheet being plumb is used only to turn away an answer that cannot be right
 * (a camera rolled far over) and to choose between two tilts that fit equally.
 */
export function trustedPose(corners: Corners, k: Intrinsics, size: number, lie: SheetLie = 'upright'): TrustedPose | { refused: PoseRefusal; detail: string } {
  const sidePx = codeSidePx(corners);
  if (sidePx < MIN_CODE_PX) return { refused: 'code_too_small', detail: `the code is only ${Math.round(sidePx)} px across` };
  const solved = solveCode(corners, k, size);
  if (!solved) return { refused: 'no_solution', detail: 'no camera position explains the code’s corners' };
  let { pose, error } = solved;
  if (lie === 'flat') {
    // A sheet on a table can be seen from any side: there is no roll to choose between two tilts by, so two that fit is a refusal.
    if (solved.other && (solved.other.error < MIN_MIRROR_ERROR_PX || solved.other.error < 2 * error)) {
      return { refused: 'two_poses', detail: 'two camera positions explain the code equally well' };
    }
    if (error > MAX_REPROJECTION_PX + MAX_REPROJECTION_SHARE * sidePx) {
      return { refused: 'poor_fit', detail: `the code’s corners miss a flat square by ${error.toFixed(1)} px` };
    }
    const elevation = cameraElevationDeg(pose);
    if (elevation < MIN_FLAT_ELEVATION_DEG) return { refused: 'too_low', detail: `the phone is only ${Math.round(elevation)}° above the sheet` };
    return { pose, error, sidePx };
  }
  if (solved.other && (solved.other.error < MIN_MIRROR_ERROR_PX || solved.other.error < 2 * error)) {
    // Two tilts fit. If only one has the camera upright, that is the one; otherwise it is a coin toss.
    const mine = Math.abs(rollDeg(pose));
    const theirs = Math.abs(rollDeg(solved.other.pose));
    if (theirs + 5 < mine) ({ pose, error } = solved.other);
    else if (!(mine + 5 < theirs)) return { refused: 'two_poses', detail: 'two camera positions explain the code equally well' };
  }
  if (error > MAX_REPROJECTION_PX + MAX_REPROJECTION_SHARE * sidePx) {
    return { refused: 'poor_fit', detail: `the code’s corners miss a flat square by ${error.toFixed(1)} px` };
  }
  const roll = rollDeg(pose);
  if (Math.abs(roll) > MAX_ROLL_DEG) return { refused: 'tilted', detail: `the sheet appears turned ${Math.round(Math.abs(roll))}° from upright` };
  return { pose, error, sidePx };
}
