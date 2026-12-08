import type { AnchorPlacement } from './api.js';
import { type FrameSpec, frameGrids, node } from './frame.js';
import type { Anchor, Vec3 } from './types.js';

const FACES: Record<AnchorPlacement['face'], { normal: Vec3; yaw: number; words: string }> = {
  // Lettered grids run along Z, numbered grids along X. "Front" is the highest letter.
  south: { normal: [0, 0, 1], yaw: 0, words: 'front face (towards the last lettered grid)' },
  north: { normal: [0, 0, -1], yaw: Math.PI, words: 'rear face (towards grid A)' },
  east: { normal: [1, 0, 0], yaw: Math.PI / 2, words: 'side face towards the last numbered grid' },
  west: { normal: [-1, 0, 0], yaw: -Math.PI / 2, words: 'side face towards grid 1' },
};

export const FACE_WORDS = Object.fromEntries(Object.entries(FACES).map(([k, v]) => [k, v.words])) as Record<AnchorPlacement['face'], string>;

export class AnchorError extends Error {}

/**
 * Turn "sheet on column B2, front face, 1.2 m up" into a place in the model. Cast columns are
 * the one thing every site has early, so the sheets are fixed to them.
 */
export function placeAnchors(spec: FrameSpec, placements: AnchorPlacement[]): Anchor[] {
  const { gridX, gridZ } = frameGrids(spec);
  const nodes = new Map<string, { x: number; z: number }>();
  gridZ.forEach((z, iz) => gridX.forEach((x, ix) => nodes.set(node(ix, iz), { x, z })));
  const anchors: Anchor[] = placements.map((p, i) => {
    const at = nodes.get(p.node);
    if (!at) throw new AnchorError(`There is no column ${p.node} on this grid.`);
    const face = FACES[p.face];
    const half = (Math.abs(face.normal[0]) * spec.column.x + Math.abs(face.normal[2]) * spec.column.z) / 2;
    const y = spec.plinth + p.height;
    const position: Vec3 = [at.x + face.normal[0] * (half + 0.003), y, at.z + face.normal[2] * (half + 0.003)];
    const eye: Vec3 = [position[0] + face.normal[0] * 2.5, spec.plinth + 1.55, position[2] + face.normal[2] * 2.5];
    return {
      id: `P${i + 1}`,
      label: `P${i + 1} · column ${p.node}`,
      kind: 'upright',
      position,
      yaw: face.yaw,
      codeSize: 0.16,
      scaleDown: 1,
      stand: { eye, target: [at.x, y + 1.2, at.z] },
      where: `On column ${p.node}, ${face.words}, code centre ${Math.round(p.height * 1000)} mm above the plinth`,
    };
  });
  const width = gridX[gridX.length - 1] ?? 0;
  const depth = gridZ[gridZ.length - 1] ?? 0;
  anchors.push({
    id: 'D1',
    label: 'D1 · desk sheet, 1:100',
    kind: 'desk',
    position: [width / 2, 0, depth / 2],
    yaw: 0,
    codeSize: 0.06,
    scaleDown: 100,
    where: 'Flat on a table. The building stands on the page at 1:100.',
  });
  return anchors;
}
