import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { type CheckMeta, CheckMetaSchema, type CheckRun, type Mark, type RunView } from '../../shared/api.js';
import { SCOPES, type Scope, chooseMarks, convexHull } from '../../shared/check/marks.js';
import type { V3 } from '../../shared/pose/linalg.js';
import type { BuildingElement, Project } from '../../shared/types.js';
import type { Provider } from '../ai/provider.js';
import { type Pictures, runCheck } from '../check.js';
import type { Config } from '../config.js';
import type { Picture } from '../images.js';
import { loadProject } from '../projects.js';
import { rgbToPicture } from '../render/picture.js';
import { type Camera, NEAR, cameraPosition, scaleCamera, toCamera } from '../render/raster.js';
import { drawDesign, seeElements } from '../render/scene.js';
import type { Store } from '../store.js';
import { MAX_PHOTO_PIXELS, POSE_ADVICE, type Refusal, decodePhoto, locateSheet, refuse } from './locate.js';
import { ASSUMED_CORNER_NOISE, type FocalSource, MAX_OUTLINE_SPREAD_M, UNREFINED_CORNER_NOISE, outlineSpread, toCodeFrame } from './pose.js';

export { MAX_PHOTO_BYTES, MAX_PHOTO_PIXELS, type Refusal, type RefusalReason } from './locate.js';

/**
 * A check from nothing but a photograph. The browser does this with a live camera and WebGL;
 * here the camera is worked out from a QR sheet in the photo, the design is drawn from that
 * camera by the software rasteriser, and the same `runCheck` judges each element.
 *
 * One photo of one small code fixes the camera only roughly. The result says how roughly
 * (`pose.outlineErrorCm`) instead of pretending the outlines are exact.
 */

/** Longer side of the two pictures a check is made from. */
export const CHECK_LONG_SIDE = 1600;

export interface PhotoCheckInput {
  projectId: string;
  /** The photograph as uploaded: JPEG, PNG or WebP. */
  photo: Buffer;
  /** When given, the sheet in the photo must be this one. */
  anchorId?: string;
  /** Which kinds of element to judge: an id from `SCOPES`. Defaults to everything in view. */
  scope?: string;
  storey?: number | 'all';
  /** The camera's field of view across the picture's width (the way up it is viewed), in degrees. Used when the photo has no EXIF focal length. */
  horizontalFovDeg?: number;
}

/** How the camera was found, and how far it can be trusted. */
export interface PoseReport {
  anchorId: string;
  /** Camera to the centre of the code, metres. */
  distanceM: number;
  /** RMS distance between the code's corners and where the pose puts them, in pixels of the photo as searched. */
  reprojectionErrorPx: number;
  focalSource: FocalSource;
  /** Focal length in pixels of the check's pictures. */
  focalPx: number;
  /** Side of the code in the photo as searched, pixels. */
  codeSizePx: number;
  /** Whether the corners were refined against the code's whole pattern, or are the decoder's own. */
  cornersRefined: boolean;
  /**
   * How far off the drawn outlines are expected to be at the elements judged (one standard
   * deviation, centimetres on site), at `outlineErrorAtM` metres from the camera. It assumes
   * the code's corners are located to 0.15 px (0.7 px when they could not be refined); a
   * soft photo or a sheet that leans or curls does worse, and a wrong focal length is not
   * counted at all.
   */
  outlineErrorCm: number;
  outlineErrorAtM: number;
  /** The same in words. */
  note: string;
}

export interface Prepared {
  project: Project;
  meta: CheckMeta;
  pictures: Pictures;
  pose: PoseReport;
  /** The solved camera in model coordinates, at the size of the check's pictures. */
  camera: Camera;
  /** Elements in view and in scope that did not fit in this check. */
  leftOut: number;
}

export interface PhotoCheckDeps {
  provider: Provider;
  config: Config;
  store: Store;
  now?: () => Date;
}

const round5 = (v: number) => Math.round(v * 1e5) / 1e5;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * An element's design outline as this camera sees it: the convex hull of its box's corners, in
 * fractions of the frame, as the browser's `capture()` computes it. Undefined when a corner is
 * behind the camera, or the box is seen edge-on, and there is no clean outline.
 */
export function elementOutline(el: BuildingElement, camera: Camera): [number, number][] | undefined {
  const pts: [number, number][] = [];
  for (const dx of [-0.5, 0.5]) {
    for (const dy of [-0.5, 0.5]) {
      for (const dz of [-0.5, 0.5]) {
        const c = toCamera(camera, [el.center[0] + dx * el.size[0], el.center[1] + dy * el.size[1], el.center[2] + dz * el.size[2]]);
        if (c[2] < NEAR) return undefined;
        pts.push([camera.cx + (camera.f * c[0]) / c[2], camera.cy + (camera.f * c[1]) / c[2]]);
      }
    }
  }
  // Points may lie a little outside the frame; the check's schema allows one frame's width each way.
  const hull = convexHull(pts).map(([x, y]) => [round5(clamp(x / camera.width, -1, 2)), round5(clamp(y / camera.height, -1, 2))] as [number, number]);
  return hull.length >= 3 ? hull : undefined;
}

const median =(values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

function poseNote(pose: Omit<PoseReport, 'note'>, codeMm: number): string {
  const focal =
    pose.focalSource === 'exif'
      ? 'The focal length was read from the photo.'
      : pose.focalSource === 'caller'
        ? 'The focal length is from the field of view sent with the photo.'
        : 'The focal length was assumed (a phone’s main camera); if the design looks larger or smaller than the building, send the photo with its EXIF data or state the field of view.';
  return (
    `The camera position comes from one ${codeMm} mm code seen from ${pose.distanceM.toFixed(1)} m, so it is approximate: ` +
    `expect outlines about ${Math.max(1, Math.round(pose.outlineErrorCm))} cm off at ${Math.round(pose.outlineErrorAtM)} m, more if the photo is soft. ` +
    // Half a degree is 0.0087 radians: the lean of a sheet nobody checked with a level.
    `A sheet that leans half a degree adds about ${Math.max(1, Math.round(0.0087 * pose.outlineErrorAtM * 100))} cm. ` +
    `Treat a reported shift of that size as within the error. ${focal}` +
    (pose.cornersRefined ? '' : ' The code’s pattern could not be matched closely, so its corners are the decoder’s own, good to about a pixel.')
  );
}

/**
 * Everything a photo check needs before a model is asked: find the sheet, solve the camera,
 * draw the design from it and choose the elements to judge. Costs no model call, so a route
 * can refuse a bad photo before spending any quota.
 */
export async function prepareSitePhoto(deps: Pick<PhotoCheckDeps, 'store'>, input: PhotoCheckInput): Promise<{ ok: true; prepared: Prepared } | Refusal> {
  const scope: Scope | undefined = SCOPES.find((s) => s.id === (input.scope ?? 'auto'));
  if (!scope) return refuse('bad_request', `There is no scope “${input.scope}”. Use one of: ${SCOPES.map((s) => s.id).join(', ')}.`);
  const storey = input.storey ?? 'all';
  if (storey !== 'all' && !(Number.isInteger(storey) && storey >= 0)) return refuse('bad_request', 'The storey must be a whole number (0 is the ground storey) or “all”.');
  if (input.horizontalFovDeg !== undefined && !(input.horizontalFovDeg >= 10 && input.horizontalFovDeg <= 140)) {
    return refuse('bad_request', 'The horizontal field of view must be between 10 and 140 degrees.');
  }
  const project = await loadProject(deps.store, input.projectId).catch(() => undefined);
  if (!project) return refuse('no_project', 'No project with this id. The link may be mistyped.');

  const decoded = await decodePhoto(input.photo);
  if ('ok' in decoded) return decoded;
  const { pixels } = decoded;

  const found = locateSheet(project, decoded, { anchorId: input.anchorId, horizontalFovDeg: input.horizontalFovDeg, want: 'upright' });
  if (!found.ok) return found;
  const { located } = found;
  const { anchor, corners, k, pose } = located;

  // The check's two pictures: the photo and the design, the same size, at most 1600 px on the longer side.
  const shrink = Math.min(1, CHECK_LONG_SIDE / Math.max(pixels.width, pixels.height));
  const width = Math.round(pixels.width * shrink);
  const height = Math.round(pixels.height * shrink);
  const camera: Camera = { ...scaleCamera(located.camera, width / pixels.width), cx: width / 2, cy: height / 2, width, height };

  const seen = seeElements(project.elements, camera);
  const chosen = chooseMarks(project.elements, seen, scope, storey);
  if (chosen.marks.length === 0) {
    const nothing = seen.size === 0;
    return refuse(
      'nothing_in_view',
      nothing
        ? `Sheet ${anchor.id} was found, but none of the building is in the photo. Step back or turn so the building is in the frame together with the sheet.`
        : `Sheet ${anchor.id} was found, but nothing this check covers (${scope.label.toLowerCase()}${storey === 'all' ? '' : `, storey ${storey}`}) is in the photo. Widen the check or turn towards that part of the building.`,
    );
  }

  const eye = cameraPosition(camera);
  const marks: Mark[] = chosen.marks.map((m) => {
    // An element with a corner behind the camera has no clean outline: fall back to its visible box.
    const hull: [number, number][] = elementOutline(m.element, camera) ?? [[m.box[0], m.box[1]], [m.box[2], m.box[1]], [m.box[2], m.box[3]], [m.box[0], m.box[3]]];
    const centre = m.element.center as V3;
    const depth = Math.round(Math.hypot(centre[0] - eye[0], centre[1] - eye[1], centre[2] - eye[2]) * 100) / 100;
    return { n: m.n, elementId: m.element.id, box: m.box, hull, area: m.area, depth };
  });

  // How far off the outlines of these elements are expected to be, given how well a code can be located.
  const centres = chosen.marks.map((m) => m.element.center as V3);
  const cornerNoise = located.cornersRefined ? ASSUMED_CORNER_NOISE : UNREFINED_CORNER_NOISE;
  const spreadPx = outlineSpread(pose, k, corners, anchor.codeSize, centres.map((c) => toCodeFrame(anchor, c)), cornerNoise);
  // A shift of p pixels at depth z is p·z/f metres on site.
  const outlineErrorM = median(
    centres.map((c, i) => {
      const depth = toCamera(camera, c)[2];
      return depth >= NEAR ? ((spreadPx[i] as number) * depth) / k.f : Number.POSITIVE_INFINITY;
    }),
  );
  const outlineErrorAtM = median(centres.map((c) => Math.hypot(c[0] - eye[0], c[1] - eye[1], c[2] - eye[2])));
  if (!(outlineErrorM <= MAX_OUTLINE_SPREAD_M)) {
    return refuse(
      'pose_unreliable',
      `The camera position cannot be trusted from this photo: the outlines would be about ${Math.round(outlineErrorM * 100)} cm off at the building, too far to compare. ${POSE_ADVICE.too_uncertain}`,
      'too_uncertain',
    );
  }

  const photoJpeg = await sharp(input.photo, { limitInputPixels: MAX_PHOTO_PIXELS }).rotate().resize(width, height, { fit: 'fill' }).jpeg({ quality: 86 }).toBuffer();
  const photo: Picture = { jpeg: photoJpeg, width, height, sha256: createHash('sha256').update(photoJpeg).digest('hex') };
  const design = await rgbToPicture(drawDesign(project.elements, camera), width, height);

  const report: Omit<PoseReport, 'note'> = {
    anchorId: anchor.id,
    distanceM: round5(Math.hypot(pose.t[0], pose.t[1], pose.t[2])),
    reprojectionErrorPx: Math.round(located.reprojectionErrorPx * 1000) / 1000,
    focalSource: located.focalSource,
    focalPx: Math.round(camera.f * 10) / 10,
    codeSizePx: Math.round(located.codeSizePx * 10) / 10,
    cornersRefined: located.cornersRefined,
    outlineErrorCm: Math.round(outlineErrorM * 1000) / 10,
    outlineErrorAtM: Math.round(outlineErrorAtM * 10) / 10,
  };
  // Where the camera looks, on plan. A camera looking straight down has no direction to state, so the view is left out.
  const aheadX = camera.r[6];
  const aheadZ = camera.r[8];
  const aheadLength = Math.hypot(aheadX, aheadZ);
  const view: RunView | undefined =
    aheadLength < 1e-9
      ? undefined
      : {
          focalPx: camera.f,
          atM: Math.round(outlineErrorAtM * 100) / 100,
          eye: [eye[0], eye[2]],
          towards: [round5(aheadX / aheadLength), round5(aheadZ / aheadLength)],
          outlineErrorCm: report.outlineErrorCm,
          codeDistanceM: report.distanceM,
        };
  const meta = CheckMetaSchema.parse({ projectId: project.id, anchorId: anchor.id, source: 'upload', marks, width, height, ...(view ? { view } : {}) } satisfies CheckMeta);
  return {
    ok: true,
    prepared: { project, meta, pictures: { photo, design }, pose: { ...report, note: poseNote(report, Math.round(anchor.codeSize * 1000)) }, camera, leftOut: chosen.leftOut },
  };
}

export type PhotoCheckResult = { ok: true; run: CheckRun; pose: PoseReport; pictures: Pictures } | Refusal;

/** Have the model judge what `prepareSitePhoto` set up. */
export async function judgePrepared(deps: Pick<PhotoCheckDeps, 'provider' | 'config' | 'now'>, prepared: Prepared): Promise<CheckRun> {
  const run = await runCheck(deps, prepared.project, prepared.meta, prepared.pictures);
  // A stored run has no field for the pose, so its caveat travels with the run's other notes.
  run.warnings.push(prepared.pose.note);
  if (prepared.leftOut > 0) run.warnings.push(`${prepared.leftOut} more element${prepared.leftOut === 1 ? ' was' : 's were'} in view but did not fit in one check; the smallest were left out.`);
  return run;
}

/**
 * Check a site photograph that has one of the project's QR sheets in view. Either a finished
 * check with the pose it rests on and the two pictures to store, or a refusal that says what
 * to do differently. A refusal has cost no model call.
 */
export async function checkSitePhoto(deps: PhotoCheckDeps, input: PhotoCheckInput): Promise<PhotoCheckResult> {
  const ready = await prepareSitePhoto(deps, input);
  if (!ready.ok) return ready;
  const run = await judgePrepared(deps, ready.prepared);
  return { ok: true, run, pose: ready.prepared.pose, pictures: ready.prepared.pictures };
}
