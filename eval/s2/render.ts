import { tabletopPhoto } from '../../server/photo/tabletop.js';
import type { S2Plan } from './plan.js';
import { anchor, cameraOf, project } from './view.js';

/**
 * Draws the picture of a rendered placement case from its plan alone, so that the truth and the picture come from one
 * description. The picture is drawn by code, not taken: it has no lens distortion, no curl in the paper and no glare,
 * so what is measured on it is a best case. The focal length is written to the file as a phone writes it.
 */
export async function renderS2(plan: Pick<S2Plan, 'box' | 'view'>): Promise<Buffer> {
  const { box, view } = plan;
  const drawn = await tabletopPhoto({
    project,
    anchor,
    camera: cameraOf(box, view),
    boxes: [{ size: box.size, x: box.x, z: box.z, alongZ: box.alongZ }],
    noise: 2,
    focalLength35: view.focal35,
  });
  return drawn.jpeg;
}
