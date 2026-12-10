import type { AnchorPlacement } from '../../../../shared/api';

/** The three heights of a QR sheet's code centre above the plinth, in metres. */
export const SHEET_HEIGHTS_M = [1.0, 1.3, 1.6] as const;

/** The most sheets a project holds (the stored project allows eight). */
export const MAX_SHEETS = 8;

export type FaceWord = 'front' | 'rear' | 'left' | 'right';

/** The face of the placement, in the words a person says. South looks to the last lettered grid (the front); west looks to grid 1 (the left). */
export const FACE_OF: Record<AnchorPlacement['face'], FaceWord> = { south: 'front', north: 'rear', west: 'left', east: 'right' };

/** The placement's face for each word: FACE_OF the other way round. */
export const PLACEMENT_OF: Record<FaceWord, AnchorPlacement['face']> = { front: 'south', rear: 'north', left: 'west', right: 'east' };

/** The order the four faces are offered in. */
export const FACE_ORDER: readonly FaceWord[] = ['front', 'left', 'right', 'rear'];

/** Press a column: take its sheet off, or put the next sheet on it (front face, 1.3 m). With eight sheets already, a column with none stays as it is. */
export function toggleSheet(anchors: readonly AnchorPlacement[], at: string): AnchorPlacement[] {
  if (anchors.some((a) => a.node === at)) return anchors.filter((a) => a.node !== at);
  if (anchors.length >= MAX_SHEETS) return [...anchors];
  return [...anchors, { node: at, face: 'south', height: 1.3 }];
}
