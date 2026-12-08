/**
 * The one EXIF field the photo check needs: the focal length as a 35 mm equivalent, which
 * phones write and which fixes the camera's field of view. Read straight from the EXIF block;
 * anything malformed is treated as "not there".
 */

const EXIF_IFD_POINTER = 0x8769;
const FOCAL_LENGTH_35MM = 0xa405;

/** The diagonal of a 35 mm film frame (36 × 24 mm), millimetres. */
export const FILM_DIAGONAL_MM = Math.hypot(36, 24);

/** `FocalLengthIn35mmFilm` in millimetres, or undefined when the block has none (0 means unknown). */
export function focalLength35(exif: Uint8Array | undefined): number | undefined {
  if (!exif || exif.length < 14) return undefined;
  const view = new DataView(exif.buffer, exif.byteOffset, exif.byteLength);
  // The block may start with "Exif\0\0" before the TIFF header.
  const base = view.getUint32(0) === 0x45786966 && view.getUint16(4) === 0 ? 6 : 0;
  const order = view.getUint16(base);
  if (order !== 0x4949 && order !== 0x4d4d) return undefined;
  const little = order === 0x4949;
  if (view.getUint16(base + 2, little) !== 42) return undefined;

  /** Find a tag in the directory at `offset`; returns where its 4-byte value field is. */
  const find = (offset: number, tag: number): { type: number; count: number; at: number } | undefined => {
    const start = base + offset;
    if (offset < 8 || start + 2 > view.byteLength) return undefined;
    const entries = view.getUint16(start, little);
    for (let i = 0; i < entries; i++) {
      const at = start + 2 + i * 12;
      if (at + 12 > view.byteLength) return undefined;
      if (view.getUint16(at, little) === tag) return { type: view.getUint16(at + 2, little), count: view.getUint32(at + 4, little), at: at + 8 };
    }
    return undefined;
  };

  const pointer = find(view.getUint32(base + 4, little), EXIF_IFD_POINTER);
  if (!pointer || pointer.type !== 4) return undefined;
  const entry = find(view.getUint32(pointer.at, little), FOCAL_LENGTH_35MM);
  if (!entry || entry.count !== 1) return undefined;
  // The standard says SHORT; a LONG is read too, since some writers use it.
  const value = entry.type === 3 ? view.getUint16(entry.at, little) : entry.type === 4 ? view.getUint32(entry.at, little) : 0;
  return value > 0 ? value : undefined;
}

/**
 * Focal length in pixels from a 35 mm equivalent. "Equivalent" means the same angle of view
 * across the frame's diagonal, so the scale is the picture's diagonal over the film's
 * (43.27 mm): for a 3:2 frame that is the familiar f35 / 36 × width, and for a phone's 4:3
 * frame it is about 4% more. The diagonal is the same whichever way up the picture is.
 */
export function focalPixelsFrom35(f35: number, width: number, height: number): number {
  return (f35 * Math.hypot(width, height)) / FILM_DIAGONAL_MM;
}
