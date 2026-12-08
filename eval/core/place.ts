// Scores a place answer (measurement.md, section 1, "Placement (S2 and S3)"): right, wrong pad stated, or Cannot place,
// and the distance between the stated spot and the written spot in millimetres on the table.
// Pure code: no `node:` import, types only from the product.
import type { Place, PlaceAnswer } from '../../shared/place/place.js';
import type { FloorSheetPrint } from '../../shared/place/sheet.js';

export type PlaceCount = 'right' | 'wrong' | 'cannot_place';

/** The pad the answer names; 'none' when it names no pad ("on no pad" is a stated place); undefined for Cannot place. */
export function statedPlace(place: Place): string | undefined {
  if (place.status !== 'placed') return undefined;
  return place.pad?.id ?? 'none';
}

/**
 * Nothing stated is 'cannot_place'; the true place stated is 'right'; every other stated place is 'wrong'.
 * So for a 'line' or a 'no_sheet' case every stated place is wrong, and 'none' is right only when the truth is 'none'.
 */
export function countPlacement(truePlace: string, place: Place): PlaceCount {
  const stated = statedPlace(place);
  if (stated === undefined) return 'cannot_place';
  return stated === truePlace ? 'right' : 'wrong';
}

const round1 = (v: number) => Math.round(v * 10) / 10;

/**
 * The case file measures from the lower left corner of the room outline, y up the page (a ruler on the sheet).
 * The product answers from the top-left corner of the code as printed, y down the page.
 */
export function codeMmFromOutlineMm(
  print: Pick<FloorSheetPrint, 'outline' | 'code'>,
  mm: readonly [number, number],
): [number, number] {
  return [print.outline.x + mm[0] - print.code.x, print.outline.y + print.outline.height - mm[1] - print.code.y];
}

/**
 * A model point (x, z) of the level in the ruler's frame: model X runs right and model Z down the page from the
 * outline's top-left corner, as floorSheetPrint lays the floor out. The generator writes its truth with this.
 */
export function outlineMmFromModel(
  print: Pick<FloorSheetPrint, 'outline' | 'scale'>,
  x: number,
  z: number,
): [number, number] {
  return [round1((x * 1000) / print.scale), round1(print.outline.height - (z * 1000) / print.scale)];
}

/** The length on the table between the written spot (ruler's frame) and the stated spot (code's frame), to 0.1 mm. */
export function distanceMm(
  print: Pick<FloorSheetPrint, 'outline' | 'code'>,
  trueSpotMm: readonly [number, number],
  stated: readonly [number, number],
): number {
  const [tx, ty] = codeMmFromOutlineMm(print, trueSpotMm);
  return round1(Math.hypot(stated[0] - tx, stated[1] - ty));
}

/** The body when it is a place answer; undefined otherwise (the runner files such a body as broke). */
export function readPlaceAnswer(body: unknown): PlaceAnswer | undefined {
  if (typeof body !== 'object' || body === null) return undefined;
  const place = (body as { place?: unknown }).place;
  if (typeof place !== 'object' || place === null) return undefined;
  const status = (place as { status?: unknown }).status;
  if (status !== 'placed' && status !== 'cannot_place') return undefined;
  return body as PlaceAnswer;
}
