import { padsOnLevel, unitOnPad } from '../../../../shared/equipment';
import { flatCamera, flatFrame } from '../../../../shared/place/flat';
import { type Place, decidePlace } from '../../../../shared/place/place';
import type { Corners, Intrinsics, Pose } from '../../../../shared/pose/pose';
import type { Anchor, BuildingElement, Project } from '../../../../shared/types';

/**
 * What the camera page draws and says, worked out without a camera: nothing here imports three.js or
 * anything of the browser, so every function runs in node.
 */

function floorOf(project: Project, anchor: Anchor): { level: number; equipment: NonNullable<Project['equipment']> } {
  const equipment = project.equipment;
  if (!anchor.floor || !equipment) throw new Error('The planned units need a floor sheet of a project with an equipment list.');
  return { level: anchor.floor.level, equipment };
}

/** The element of the project with this id. A project built from its equipment list always has it. */
function elementOf(project: Project, id: string): BuildingElement {
  const element = project.elements.find((e) => e.id === id);
  if (!element) throw new Error(`The project has no element ${id}.`);
  return element;
}

/** The pads of the sheet's floor, then the units planned on those pads, as the elements the overlay draws. */
export function floorElements(project: Project, anchor: Anchor): BuildingElement[] {
  const { level, equipment } = floorOf(project, anchor);
  const pads = padsOnLevel(equipment, level);
  const out: BuildingElement[] = pads.map((pad) => elementOf(project, `PAD-${pad.id}`));
  for (const pad of pads) {
    const unit = unitOnPad(equipment, pad.id);
    if (unit) out.push(elementOf(project, `UNIT-${unit.tag}`));
  }
  return out;
}

export interface PadTag {
  /** The element the tag belongs to: the unit's when one is planned, the pad's otherwise. */
  id: string;
  padId: string;
  /** The planned unit's tag; the pad's id when no unit is planned on it. */
  label: string;
  /** The centre of the top face of the unit (of the pad when no unit is planned), model metres. */
  top: [number, number, number];
}

/** One tag per pad of the sheet's floor, in the order of the equipment list. */
export function tagsOf(project: Project, anchor: Anchor): PadTag[] {
  const { level, equipment } = floorOf(project, anchor);
  const floor = project.levels[level];
  if (floor === undefined) throw new Error(`The project has no level ${level}.`);
  return padsOnLevel(equipment, level).map((pad) => {
    const unit = unitOnPad(equipment, pad.id);
    const base = floor + pad.height;
    return unit
      ? { id: `UNIT-${unit.tag}`, padId: pad.id, label: unit.tag, top: [pad.x, base + unit.height, pad.z] }
      : { id: `PAD-${pad.id}`, padId: pad.id, label: pad.id, top: [pad.x, base, pad.z] };
  });
}

/** What the live view knows of one solved frame. */
export interface LivePlaceFrame {
  width: number;
  height: number;
  pose: Pose;
  k: Intrinsics;
  corners: Corners;
  /** True when the focal length was measured on this device; false when it is assumed. */
  calibrated: boolean;
}

/**
 * The place under the centre mark of the live view, by the same code the server runs on a still
 * (`decidePlace`). It is what the person sees while aiming, not a result: the check's place is the
 * server's, from the still.
 */
export function livePlace(project: Project, anchor: Anchor, frame: LivePlaceFrame): Place {
  return decidePlace(
    {
      project,
      anchor,
      camera: flatCamera(flatFrame(anchor, project), frame.pose, frame.k),
      aim: [frame.width / 2, frame.height / 2],
      aimAt: 'unit',
    },
    { pose: frame.pose, k: frame.k, corners: frame.corners, cornersRefined: false, focalSource: frame.calibrated ? 'caller' : 'default' },
  );
}
