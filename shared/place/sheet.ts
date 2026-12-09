import type { Anchor, Project } from '../types.js';
import { levelName, levelNameHi } from '../types.js';

/** The sample job's name as the printed pages carry it, in place of a "sample data" tag. */
export const SAMPLE_JOB_NAME = { en: 'Plant building, sample job', hi: 'प्लांट बिल्डिंग, सैंपल जॉब' } as const;

/** The scale of a floor sheet: 1:50. */
export const FLOOR_SCALE = 50;
/** The printed code is 60 mm wide. */
export const FLOOR_CODE_M = 0.06;
export const A4_LANDSCAPE_MM = { width: 297, height: 210 } as const;
/** The least white edge a home printer leaves. */
export const FLOOR_PRINT_MARGIN_MM = 10;
/** White kept round the code: four modules of a 29-module code 60 mm wide. */
export const FLOOR_CODE_CLEAR_MM = 8;

/** Millimetres of paper for one metre of floor: 1000 / 50. */
const MM_PER_M = 1000 / FLOOR_SCALE;

export const floorSheetId = (level: number): string => `F${level}`;

export const isFloorSheet = (anchor: Anchor): boolean => anchor.kind === 'desk' && anchor.floor !== undefined;

export interface RectMm {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LineMm {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface FloorSheetPrint {
  page: { width: 297; height: 210 };
  scale: 50;
  outline: RectMm;
  gridLines: LineMm[];
  pads: { id: string; rect: RectMm; tagAt: [number, number] }[];
  code: RectMm;
  codeClear: RectMm;
  captions: { en: string; hi: string }[];
}

/** Paper arithmetic leaves dust like 28.499999999999996; a printed millimetre is kept to a thousandth. */
const mm = (v: number) => Math.round(v * 1000) / 1000;

/**
 * Everything the floor sheet shows, in millimetres from the top-left corner of the page. The
 * floor is centred on the page; a model point (x, z) of that level prints at
 * (left + x * 20, top + z * 20).
 */
export function floorSheetPrint(project: Project, anchor: Anchor): FloorSheetPrint {
  const floor = anchor.floor;
  if (floor === undefined) throw new Error(`Sheet ${anchor.id} is not a floor sheet.`);
  const width = project.gridX[project.gridX.length - 1] ?? 0;
  const depth = project.gridZ[project.gridZ.length - 1] ?? 0;
  const left = (A4_LANDSCAPE_MM.width - width * MM_PER_M) / 2;
  const top = (A4_LANDSCAPE_MM.height - depth * MM_PER_M) / 2;
  const px = (x: number) => mm(left + x * MM_PER_M);
  const pz = (z: number) => mm(top + z * MM_PER_M);

  const outline: RectMm = { x: px(0), y: pz(0), width: mm(width * MM_PER_M), height: mm(depth * MM_PER_M) };

  const codeMm = anchor.codeSize * 1000;
  const cx = px(anchor.position[0]);
  const cy = pz(anchor.position[2]);
  const code: RectMm = { x: mm(cx - codeMm / 2), y: mm(cy - codeMm / 2), width: mm(codeMm), height: mm(codeMm) };
  const codeClear: RectMm = {
    x: mm(code.x - FLOOR_CODE_CLEAR_MM),
    y: mm(code.y - FLOOR_CODE_CLEAR_MM),
    width: mm(code.width + 2 * FLOOR_CODE_CLEAR_MM),
    height: mm(code.height + 2 * FLOOR_CODE_CLEAR_MM),
  };

  const gridLines: LineMm[] = [];
  const cutX0 = codeClear.x;
  const cutX1 = codeClear.x + codeClear.width;
  const cutY0 = codeClear.y;
  const cutY1 = codeClear.y + codeClear.height;
  for (const x of project.gridX) {
    const at = px(x);
    const y1 = outline.y;
    const y2 = mm(outline.y + outline.height);
    if (at > cutX0 && at < cutX1) {
      if (y1 < cutY0) gridLines.push({ x1: at, y1, x2: at, y2: Math.min(y2, cutY0) });
      if (y2 > cutY1) gridLines.push({ x1: at, y1: Math.max(y1, cutY1), x2: at, y2 });
    } else {
      gridLines.push({ x1: at, y1, x2: at, y2 });
    }
  }
  for (const z of project.gridZ) {
    const at = pz(z);
    const x1 = outline.x;
    const x2 = mm(outline.x + outline.width);
    if (at > cutY0 && at < cutY1) {
      if (x1 < cutX0) gridLines.push({ x1, y1: at, x2: Math.min(x2, cutX0), y2: at });
      if (x2 > cutX1) gridLines.push({ x1: Math.max(x1, cutX1), y1: at, x2, y2: at });
    } else {
      gridLines.push({ x1, y1: at, x2, y2: at });
    }
  }

  const pads = (project.equipment?.pads ?? [])
    .filter((p) => p.level === floor.level)
    .map((p) => {
      const rect: RectMm = { x: px(p.x - p.sizeX / 2), y: pz(p.z - p.sizeZ / 2), width: mm(p.sizeX * MM_PER_M), height: mm(p.sizeZ * MM_PER_M) };
      return { id: p.id, rect, tagAt: [mm(rect.x + 2), mm(rect.y + rect.height - 1.5)] as [number, number] };
    });

  const room = floor.room === undefined ? undefined : project.equipment?.rooms.find((r) => r.level === floor.level && r.name === floor.room);
  const captions: { en: string; hi: string }[] = [
    room ? { en: room.name, hi: room.nameHi ?? room.name } : { en: levelName(floor.level), hi: levelNameHi(floor.level) },
    { en: 'Table model at 1:50', hi: 'टेबल मॉडल, 1:50' },
  ];
  if (project.sample === true) captions.push({ ...SAMPLE_JOB_NAME });

  return { page: { width: 297, height: 210 }, scale: 50, outline, gridLines, pads, code, codeClear, captions };
}

/**
 * Millimetres on the paper from the top-left corner of the code as printed, x to the right and
 * y down the page, for a model point (x, z). The unit of the measurement plan's `true_spot_mm`.
 */
export function spotOnSheetMm(anchor: Anchor, x: number, z: number): [number, number] {
  return [((x - anchor.position[0]) / anchor.scaleDown) * 1000 + anchor.codeSize * 500, ((z - anchor.position[2]) / anchor.scaleDown) * 1000 + anchor.codeSize * 500];
}
