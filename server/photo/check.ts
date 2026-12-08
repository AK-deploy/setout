import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { type CheckMeta, CheckMetaSchema, type CheckRun, type Mark } from '../../shared/api.js';
import { SCOPES, type Scope, chooseMarks, convexHull } from '../../shared/check/marks.js';
import type { V3 } from '../../shared/pose/linalg.js';
import type { Corners, Intrinsics } from '../../shared/pose/pose.js';
import { readAnchorLink } from '../../shared/qr/link.js';
import type { Anchor, BuildingElement, Project } from '../../shared/types.js';
import type { Provider } from '../ai/provider.js';
import { type Pictures, runCheck } from '../check.js';
import type { Config } from '../config.js';
import type { Picture } from '../images.js';
import { loadProject } from '../projects.js';
import { rgbToPicture } from '../render/picture.js';
import { type Camera, NEAR, cameraPosition, scaleCamera, toCamera } from '../render/raster.js';
import { drawDesign, seeElements } from '../render/scene.js';
import type { Store } from '../store.js';
import { focalLength35 } from './exif.js';
import { type FoundCode, type Pixels, findCodes, luminance } from './find.js';
import { ASSUMED_CORNER_NOISE, type FocalSource, MAX_OUTLINE_SPREAD_M, type PoseRefusal, UNREFINED_CORNER_NOISE, chooseFocal, modelCamera, outlineSpread, toCodeFrame, trustedPose } from './pose.js';
import { refineCorners } from './refine.js';

/**
 * A check from nothing but a photograph. The browser does this with a live camera and WebGL;
 * here the camera is worked out from a QR sheet in the photo, the design is drawn from that
 * camera by the software rasteriser, and the same `runCheck` judges each element.
 *
 * One photo of one small code fixes the camera only roughly. The result says how roughly
 * (`pose.outlineErrorCm`) instead of pretending the outlines are exact.
 */

/** The largest upload accepted, and the most pixels a photo may have. */
export const MAX_PHOTO_BYTES = 16 * 1024 * 1024;
export const MAX_PHOTO_PIXELS = 50_000_000;
/** The code is looked for at up to this many pixels: a 12-megapixel phone photo is searched as it is. */
const SEARCH_PIXELS = 12_500_000;
/** Longer side of the two pictures a check is made from. */
export const CHECK_LONG_SIDE = 1600;
const MIN_SIDE = 160;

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

export type RefusalReason =
  | 'bad_request'
  | 'bad_photo'
  | 'no_project'
  | 'no_code'
  | 'not_a_sheet'
  | 'other_project'
  | 'other_anchor'
  | 'unknown_anchor'
  | 'desk_sheet'
  | 'pose_unreliable'
  | 'nothing_in_view';

export interface Refusal {
  ok: false;
  reason: RefusalReason;
  /** A plain sentence a site engineer can act on. */
  message: string;
  /** For `pose_unreliable`: what exactly was wrong with the pose. */
  detail?: PoseRefusal;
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

const refuse = (reason: RefusalReason, message: string, detail?: PoseRefusal): Refusal => ({ ok: false, reason, message, ...(detail ? { detail } : {}) });

const POSE_ADVICE: Record<PoseRefusal, string> = {
  code_too_small: 'Stand closer to the sheet, about 1 m from it, keep it in the frame with the building, and take the photo again.',
  two_poses: 'Stand closer to the sheet, about 1 m from it and a step to one side rather than square in front, then take the photo again.',
  poor_fit: 'Check the sheet is flat and fully in view, hold the phone still, and take the photo again.',
  tilted: 'Hold the phone upright, check the sheet is fixed plumb, and take the photo again.',
  no_solution: 'Take the photo again with the whole sheet in view.',
  too_uncertain: 'Stand closer to the sheet, about 1 m from it and a step to one side rather than square in front, or send the photo at its full resolution.',
  too_low: 'Stand over the unit and aim down at it. Take the photo again.',
};

interface Decoded {
  pixels: Pixels;
  exif35: number | undefined;
}

/** Decode the upload the right way up, at the size the code is searched at. */
async function decode(bytes: Buffer): Promise<Decoded | Refusal> {
  if (bytes.length === 0) return refuse('bad_photo', 'The photo is empty.');
  if (bytes.length > MAX_PHOTO_BYTES) return refuse('bad_photo', 'The photo is larger than 16 MB. Send a smaller copy.');
  try {
    const meta = await sharp(bytes, { limitInputPixels: MAX_PHOTO_PIXELS }).metadata();
    if (!meta.width || !meta.height || !['jpeg', 'png', 'webp'].includes(meta.format ?? '')) return refuse('bad_photo', 'The photo must be a JPEG, PNG or WebP picture.');
    if (Math.min(meta.width, meta.height) < MIN_SIDE) return refuse('bad_photo', 'The photo is too small to check. Send it at full size.');
    const shrink = Math.min(1, Math.sqrt(SEARCH_PIXELS / (meta.width * meta.height)));
    // `rotate()` with no angle turns the picture the way its EXIF says it was held; orientations
    // 5 to 8 are quarter turns, after which the stored height is the width.
    let image = sharp(bytes, { limitInputPixels: MAX_PHOTO_PIXELS }).rotate();
    const uprightWidth = (meta.orientation ?? 1) >= 5 ? meta.height : meta.width;
    if (shrink < 1) image = image.resize({ width: Math.round(uprightWidth * shrink) });
    const { data, info } = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    return {
      pixels: { width: info.width, height: info.height, rgba: new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength) },
      exif35: focalLength35(meta.exif),
    };
  } catch {
    return refuse('bad_photo', 'The photo is not a picture we can read, or has more than 50 megapixels.');
  }
}

/** Find the sheet this check may use: a code of ours, for this project, and for the anchor asked for if one was. */
function findSheet(pixels: Pixels, project: Project, anchorId: string | undefined): { code: FoundCode; anchor: Anchor } | Refusal {
  // The most useful thing to tell the person, should no usable sheet turn up.
  let best: Refusal = refuse('no_code', 'No QR sheet was found in the photo. Take it again with one of this project’s printed sheets fully in view, in focus and evenly lit.');
  let rank = 0;
  const note = (r: number, refusal: Refusal) => {
    if (r > rank) {
      rank = r;
      best = refusal;
    }
  };
  for (const code of findCodes(pixels)) {
    const named = readAnchorLink(code.text);
    if (!named) {
      note(1, refuse('not_a_sheet', 'The QR code in the photo is not one of this app’s sheets. Photograph a sheet printed for this project.'));
      continue;
    }
    if (named.projectId !== project.id) {
      note(2, refuse('other_project', 'The QR sheet in the photo belongs to another project. Photograph a sheet printed for this project.'));
      continue;
    }
    const anchor = project.anchors.find((a) => a.id === named.anchorId);
    if (!anchor) {
      note(3, refuse('unknown_anchor', `The sheet in the photo (${named.anchorId}) is not one of this project’s sheets. It may be an old print: print the sheets again.`));
      continue;
    }
    if (anchor.kind !== 'upright') {
      note(4, refuse('desk_sheet', `Sheet ${anchor.id} is the desk sheet, which stands a small model on a table. Photograph one of the sheets fixed on site.`));
      continue;
    }
    if (anchorId !== undefined && anchor.id !== anchorId) {
      note(5, refuse('other_anchor', `The photo shows sheet ${anchor.id}, but the check was asked for sheet ${anchorId}. Photograph sheet ${anchorId}, or leave the sheet out of the request.`));
      continue;
    }
    return { code, anchor };
  }
  return best;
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

  const decoded = await decode(input.photo);
  if ('ok' in decoded) return decoded;
  const { pixels } = decoded;

  const sheet = findSheet(pixels, project, input.anchorId);
  if ('ok' in sheet) return sheet;
  const { code, anchor } = sheet;

  // The decoder's corners are good to about half a pixel; the pose needs far better.
  const refined = refineCorners({ width: pixels.width, height: pixels.height, data: luminance(pixels) }, code.corners, code.version);
  const corners: Corners = refined?.corners ?? code.corners;

  const focal = chooseFocal(pixels.width, pixels.height, decoded.exif35, input.horizontalFovDeg);
  const k: Intrinsics = { f: focal.f, cx: pixels.width / 2, cy: pixels.height / 2 };
  const trusted = trustedPose(corners, k, anchor.codeSize);
  if ('refused' in trusted) {
    return refuse('pose_unreliable', `The camera position cannot be trusted from this photo: ${trusted.detail}. ${POSE_ADVICE[trusted.refused]}`, trusted.refused);
  }

  // The check's two pictures: the photo and the design, the same size, at most 1600 px on the longer side.
  const shrink = Math.min(1, CHECK_LONG_SIDE / Math.max(pixels.width, pixels.height));
  const width = Math.round(pixels.width * shrink);
  const height = Math.round(pixels.height * shrink);
  const camera: Camera = { ...scaleCamera(modelCamera(anchor, trusted.pose, k, pixels.width, pixels.height), width / pixels.width), cx: width / 2, cy: height / 2, width, height };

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

  const marks: Mark[] = chosen.marks.map((m) => {
    // An element with a corner behind the camera has no clean outline: fall back to its visible box.
    const hull: [number, number][] = elementOutline(m.element, camera) ?? [[m.box[0], m.box[1]], [m.box[2], m.box[1]], [m.box[2], m.box[3]], [m.box[0], m.box[3]]];
    return { n: m.n, elementId: m.element.id, box: m.box, hull, area: m.area };
  });

  // How far off the outlines of these elements are expected to be, given how well a code can be located.
  const eye = cameraPosition(camera);
  const centres = chosen.marks.map((m) => m.element.center as V3);
  const cornerNoise = refined ? ASSUMED_CORNER_NOISE : UNREFINED_CORNER_NOISE;
  const spreadPx = outlineSpread(trusted.pose, k, corners, anchor.codeSize, centres.map((c) => toCodeFrame(anchor, c)), cornerNoise);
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
    distanceM: round5(Math.hypot(trusted.pose.t[0], trusted.pose.t[1], trusted.pose.t[2])),
    reprojectionErrorPx: Math.round(trusted.error * 1000) / 1000,
    focalSource: focal.source,
    focalPx: Math.round(camera.f * 10) / 10,
    codeSizePx: Math.round(trusted.sidePx * 10) / 10,
    cornersRefined: refined !== undefined,
    outlineErrorCm: Math.round(outlineErrorM * 1000) / 10,
    outlineErrorAtM: Math.round(outlineErrorAtM * 10) / 10,
  };
  const meta = CheckMetaSchema.parse({ projectId: project.id, anchorId: anchor.id, source: 'upload', marks, width, height } satisfies CheckMeta);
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
