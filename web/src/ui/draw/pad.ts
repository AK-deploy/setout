import { floorSheetId, isFloorSheet } from '../../../../shared/place/sheet';
import type { Project } from '../../../../shared/types';
import type { UnitCheck } from '../../../../shared/unit/types';
import type { FloorSheetParts } from './FloorSheetDrawing';

export type PadDrawingFacts = Pick<FloorSheetParts, 'anchor' | 'hot' | 'unit' | 'aim' | 'elsewhere'>;

/**
 * What a stored unit check holds of the floor sheet: the sheet it was placed on, the pad the aim fell on, the aim,
 * and, when the check names a unit the records know with its sizes in the equipment list, that unit's box on the
 * middle of that pad (the product knows the pad and the unit, not the unit's own outline) and, for a unit planned
 * elsewhere, the reference of the sheet where it is planned. Undefined when the check was not placed on a floor
 * sheet of the project: there is no pad drawing then.
 */
export function padDrawingOf(check: Pick<UnitCheck, 'place' | 'unit' | 'outcome'>, project: Project): PadDrawingFacts | undefined {
  const place = check.place;
  if (place.status !== 'placed') return undefined;
  const anchor = project.anchors.find((a) => a.id === place.sheet);
  if (!anchor || !isFloorSheet(anchor)) return undefined;
  const facts: PadDrawingFacts = { anchor };
  if (place.pad) facts.hot = place.pad.id;
  if (place.spot) facts.aim = [place.spot.x, place.spot.z];
  const tag = check.unit?.tag;
  const unit = tag === undefined ? undefined : project.equipment?.units.find((u) => u.tag === tag);
  const pad = place.pad ? project.equipment?.pads.find((p) => p.id === place.pad?.id) : undefined;
  if (unit && pad) {
    const away = check.outcome === 'right_model_planned_elsewhere';
    facts.unit = { x: pad.x, z: pad.z, length: unit.length, width: unit.width, away };
    const { plannedPad, plannedLevel } = check.unit ?? {};
    if (away && plannedPad !== undefined && plannedLevel !== undefined) facts.elsewhere = `${plannedPad} / ${floorSheetId(plannedLevel)}`;
  }
  return facts;
}
