import sharp from 'sharp';
import type { Corners, Intrinsics, Pose } from '../../shared/pose/pose.js';
import { isFloorSheet } from '../../shared/place/sheet.js';
import { readAnchorLink } from '../../shared/qr/link.js';
import type { Anchor, Project } from '../../shared/types.js';
import type { Camera } from '../render/raster.js';
import { focalLength35 } from './exif.js';
import { type FoundCode, type Pixels, findCodes, luminance } from './find.js';
import { type FocalSource, type PoseRefusal, type SheetLie, chooseFocal, modelCamera, sheetLie, trustedPose } from './pose.js';
import { refineCorners } from './refine.js';

/**
 * Finding a project's sheet in a photograph and solving the camera from it: the one step both
 * consumers of a still share. The structure check asks for an upright sheet fixed on site; a
 * place by position asks for the floor sheet lying on a table.
 */

/** The largest upload accepted, and the most pixels a photo may have. */
export const MAX_PHOTO_BYTES = 16 * 1024 * 1024;
export const MAX_PHOTO_PIXELS = 50_000_000;
/** The code is looked for at up to this many pixels: a 12-megapixel phone photo is searched as it is. */
const SEARCH_PIXELS = 12_500_000;
const MIN_SIDE = 160;

export type RefusalReason =
  | 'bad_request'
  | 'bad_photo'
  | 'no_project'
  | 'no_floor_sheet_in_project'
  | 'no_code'
  | 'not_a_sheet'
  | 'other_project'
  | 'other_anchor'
  | 'unknown_anchor'
  | 'desk_sheet'
  | 'floor_sheet'
  | 'not_a_floor_sheet'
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

export const refuse = (reason: RefusalReason, message: string, detail?: PoseRefusal): Refusal => ({ ok: false, reason, message, ...(detail ? { detail } : {}) });

export const POSE_ADVICE: Record<PoseRefusal, string> = {
  code_too_small: 'Stand closer to the sheet, about 1 m from it, keep it in the frame with the building, and take the photo again.',
  two_poses: 'Stand closer to the sheet, about 1 m from it and a step to one side rather than square in front, then take the photo again.',
  poor_fit: 'Check the sheet is flat and fully in view, hold the phone still, and take the photo again.',
  tilted: 'Hold the phone upright, check the sheet is fixed plumb, and take the photo again.',
  no_solution: 'Take the photo again with the whole sheet in view.',
  too_uncertain: 'Stand closer to the sheet, about 1 m from it and a step to one side rather than square in front, or send the photo at its full resolution.',
  too_low: 'Stand over the unit and aim down at it. Take the photo again.',
};

export interface Decoded {
  pixels: Pixels;
  exif35: number | undefined;
}

/** Decode the upload the right way up, at the size the code is searched at. */
export async function decodePhoto(bytes: Buffer): Promise<Decoded | Refusal> {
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

/** Find the sheet this caller may use: a code of ours, for this project, of the kind wanted, and for the anchor asked for if one was. */
export function findSheet(pixels: Pixels, project: Project, anchorId: string | undefined, want: 'upright' | 'floor'): { code: FoundCode; anchor: Anchor } | Refusal {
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
    if (want === 'upright') {
      if (isFloorSheet(anchor)) {
        note(4, refuse('floor_sheet', `Sheet ${anchor.id} is a floor sheet, which lays one floor on a table at 1:50. Photograph one of the sheets fixed on site.`));
        continue;
      }
      if (anchor.kind !== 'upright') {
        note(4, refuse('desk_sheet', `Sheet ${anchor.id} is the desk sheet, which stands a small model on a table. Photograph one of the sheets fixed on site.`));
        continue;
      }
    } else if (!isFloorSheet(anchor)) {
      note(4, refuse('not_a_floor_sheet', `Sheet ${anchor.id} is not a floor sheet. Photograph the floor sheet lying on the table.`));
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

/** A sheet found in a photograph and the camera it gives. */
export interface Located {
  anchor: Anchor;
  lie: SheetLie;
  /** The photo as searched. */
  width: number;
  height: number;
  corners: Corners;
  cornersRefined: boolean;
  k: Intrinsics;
  focalSource: FocalSource;
  pose: Pose;
  reprojectionErrorPx: number;
  codeSizePx: number;
  /** The camera in model metres, at the size searched. */
  camera: Camera;
}

export interface LocateOptions {
  anchorId?: string;
  horizontalFovDeg?: number;
  want: 'upright' | 'floor';
}

/** Find the sheet, refine its corners, choose the focal length, solve the camera and decide whether to trust it. */
export function locateSheet(project: Project, decoded: Decoded, options: LocateOptions): { ok: true; located: Located } | Refusal {
  const { pixels } = decoded;
  const sheet = findSheet(pixels, project, options.anchorId, options.want);
  if ('ok' in sheet) return sheet;
  const { code, anchor } = sheet;

  // The decoder's corners are good to about half a pixel; the pose needs far better.
  const refined = refineCorners({ width: pixels.width, height: pixels.height, data: luminance(pixels) }, code.corners, code.version);
  const corners: Corners = refined?.corners ?? code.corners;

  const focal = chooseFocal(pixels.width, pixels.height, decoded.exif35, options.horizontalFovDeg);
  const k: Intrinsics = { f: focal.f, cx: pixels.width / 2, cy: pixels.height / 2 };
  const lie = sheetLie(anchor);
  const trusted = trustedPose(corners, k, anchor.codeSize, lie);
  if ('refused' in trusted) {
    return refuse('pose_unreliable', `The camera position cannot be trusted from this photo: ${trusted.detail}. ${POSE_ADVICE[trusted.refused]}`, trusted.refused);
  }
  return {
    ok: true,
    located: {
      anchor,
      lie,
      width: pixels.width,
      height: pixels.height,
      corners,
      cornersRefined: refined !== undefined,
      k,
      focalSource: focal.source,
      pose: trusted.pose,
      reprojectionErrorPx: trusted.error,
      codeSizePx: trusted.sidePx,
      camera: modelCamera(anchor, trusted.pose, k, pixels.width, pixels.height, project),
    },
  };
}
