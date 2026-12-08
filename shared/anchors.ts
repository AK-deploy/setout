import type { AnchorPlacement } from './api.js';
import type { Equipment, FloorSheetPlacement } from './equipment.js';
import { padRect, padsOnLevel, roomAt } from './equipment.js';
import { type FrameSpec, floorLevel, frameGrids, node } from './frame.js';
import { A4_LANDSCAPE_MM, FLOOR_CODE_CLEAR_MM, FLOOR_CODE_M, FLOOR_PRINT_MARGIN_MM, FLOOR_SCALE, floorSheetId } from './place/sheet.js';
import type { Anchor, Vec3 } from './types.js';
import { levelName } from './types.js';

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

/** Metres of floor for one millimetre of paper at 1:50 is 0.05. */
const M_PER_MM = FLOOR_SCALE / 1000;
const round2 = (n: number) => String(Math.round(n * 100) / 100);

/**
 * One anchor per floor sheet: a desk sheet that lays one floor flat at 1:50, with the code
 * printed inside the room. A sheet that cannot be printed is refused with its reason.
 */
export function floorSheetAnchors(spec: FrameSpec, equipment: Equipment, sheets: FloorSheetPlacement[]): Anchor[] {
  const { gridX, gridZ } = frameGrids(spec);
  const width = gridX[gridX.length - 1] ?? 0;
  const depth = gridZ[gridZ.length - 1] ?? 0;
  const maxWidth = (A4_LANDSCAPE_MM.width - 2 * FLOOR_PRINT_MARGIN_MM) * M_PER_MM;
  const maxDepth = (A4_LANDSCAPE_MM.height - 2 * FLOOR_PRINT_MARGIN_MM) * M_PER_MM;
  const half = ((FLOOR_CODE_M * 1000 + 2 * FLOOR_CODE_CLEAR_MM) * M_PER_MM) / 2;
  const EPS = 1e-9;
  const seen = new Set<number>();

  return sheets.map((sheet) => {
    const { level, codeX, codeZ } = sheet;
    if (!Number.isInteger(level) || level < 0 || level > spec.stage.castStoreys) throw new AnchorError(`There is no floor at ${levelName(level)}.`);
    if (seen.has(level)) throw new AnchorError(`${levelName(level)} has two floor sheets.`);
    seen.add(level);
    if (width > maxWidth + EPS || depth > maxDepth + EPS) {
      throw new AnchorError(`This floor is ${round2(width)} by ${round2(depth)} m. At 1:50 it does not fit one A4 page (${round2(maxWidth)} by ${round2(maxDepth)} m at most).`);
    }
    if (codeX - half < -EPS || codeX + half > width + EPS || codeZ - half < -EPS || codeZ + half > depth + EPS) {
      throw new AnchorError(`The code of the ${levelName(level)} floor sheet reaches outside the floor.`);
    }
    for (const pad of padsOnLevel(equipment, level)) {
      const r = padRect(pad);
      if (codeX - half < r.x1 - EPS && r.x0 < codeX + half - EPS && codeZ - half < r.z1 - EPS && r.z0 < codeZ + half - EPS) {
        throw new AnchorError(`The code of the ${levelName(level)} floor sheet lies on pad ${pad.id}.`);
      }
    }
    const room = roomAt(spec, equipment, level, codeX, codeZ);
    const id = floorSheetId(level);
    return {
      id,
      label: room ? `${id}, ${room.name}` : `${id}, ${levelName(level)}`,
      kind: 'desk',
      position: [codeX, floorLevel(spec, level), codeZ],
      yaw: 0,
      codeSize: FLOOR_CODE_M,
      scaleDown: FLOOR_SCALE,
      floor: { level, ...(room ? { room: room.name } : {}) },
      where: 'Flat on a table. Table model at 1:50.',
    } satisfies Anchor;
  });
}
