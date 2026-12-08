import { padsOnLevel, unitOnPad } from '../../shared/equipment.js';
import type { UnitCheck } from '../../shared/unit/types.js';
import type { BuildingElement, Project } from '../../shared/types.js';
import { elementOutline } from '../photo/check.js';
import { type Camera, cameraPosition } from '../render/raster.js';

type Scene = NonNullable<UnitCheck['scene']>;

/**
 * What is planned on one floor, as the camera that was solved sees it: the outline of every pad
 * and of every unit planned on one, as fractions of the picture. It is the plan and nothing
 * else. What stands on a pad is read from the plate, never drawn here.
 */
export function sceneOf(project: Project, level: number, camera: Camera, observedPad?: string): Scene {
  const equipment = project.equipment;
  if (!equipment) throw new Error(`The project ${project.id} has no equipment list, so there is nothing planned to draw.`);
  const eye = cameraPosition(camera);
  const elementOf = (id: string): BuildingElement => {
    const el = project.elements.find((e) => e.id === id);
    if (!el) throw new Error(`The project ${project.id} has no element ${id}.`);
    return el;
  };

  const outlines: Scene['outlines'] = [];
  const add = (el: BuildingElement, kind: 'pad' | 'unit', label: string): void => {
    const hull = elementOutline(el, camera);
    if (!hull) return;
    const depth = Math.hypot(el.center[0] - eye[0], el.center[1] - eye[1], el.center[2] - eye[2]);
    outlines.push({ id: el.id, kind, label, hull, depth });
  };

  for (const pad of padsOnLevel(equipment, level)) {
    add(elementOf(`PAD-${pad.id}`), 'pad', pad.id);
    const unit = unitOnPad(equipment, pad.id);
    if (unit) add(elementOf(`UNIT-${unit.tag}`), 'unit', unit.tag);
  }

  const scene: Scene = { outlines };
  if (observedPad !== undefined) {
    const padHull = outlines.find((o) => o.id === `PAD-${observedPad}`)?.hull;
    if (padHull) scene.padHull = padHull;
  }
  return scene;
}
