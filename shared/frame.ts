import type { BuildingElement, ElementKind, Vec3 } from './types.js';
import { gridLetter, storeyName } from './types.js';

/**
 * A reinforced-concrete frame described the way an Indian structural drawing set describes it:
 * a column grid, storey heights, one column and beam size, a slab thickness, and how far the
 * work has got. Most sites here have these numbers on paper and no 3D model at all, so the
 * model is generated from them.
 */
export interface FrameSpec {
  /** Bay widths between numbered grids (1-2, 2-3 …), metres. */
  baysX: number[];
  /** Bay widths between lettered grids (A-B, B-C …), metres. */
  baysZ: number[];
  /** Plinth (ground-floor finished level) above natural ground, metres. */
  plinth: number;
  /** Floor-to-floor height of each storey, metres. The length is the number of storeys. */
  storeyHeights: number[];
  /** Column size: width along X and depth along Z, metres. */
  column: { x: number; z: number };
  /** Beam width and overall depth, metres. */
  beam: { width: number; depth: number };
  slabThickness: number;
  /** External brick wall thickness, metres (230 = one-brick wall). */
  wallThickness: number;
  concreteGrade: string;
  steelGrade: string;
  columnBars: string;
  columnTies: string;
  beamBars: string;
  slabBars: string;
  /** What should be standing today. */
  stage: FrameStage;
}

export const SCAFFOLD_FACES = ['none', 'front', 'rear', 'left', 'right'] as const;
export type ScaffoldFace = (typeof SCAFFOLD_FACES)[number];

export interface FrameStage {
  /** Storeys whose columns, beams and slab are cast. */
  castStoreys: number;
  /** Columns of the next storey are cast, with starter bars left for the one above. */
  columnsAbove: boolean;
  /** Storeys whose external brickwork is up. */
  brickworkStoreys: number;
  /** Edge protection on the highest cast slab. */
  edgeProtection: boolean;
  /** Which face has an access scaffold. "Front" is the highest lettered grid, "left" is grid 1. */
  scaffold: ScaffoldFace;
  /** Props and shuttering standing on the highest cast slab, in these bays (`ix:iz`). */
  proppedBays: string[];
}

const mm = (m: number) => Math.round(m * 1000);

function cumulative(bays: number[]): number[] {
  const out = [0];
  for (const b of bays) out.push(round3((out[out.length - 1] ?? 0) + b));
  return out;
}

/** A schedule line goes into an element's data only when the project gave one. */
function given(label: string, value: string): Record<string, string> {
  return value.trim() === '' ? {} : { [label]: value };
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export function frameLevels(spec: FrameSpec): number[] {
  const levels = [spec.plinth];
  for (const h of spec.storeyHeights) levels.push(round3((levels[levels.length - 1] ?? 0) + h));
  return levels;
}

export function frameGrids(spec: FrameSpec): { gridX: number[]; gridZ: number[] } {
  return { gridX: cumulative(spec.baysX), gridZ: cumulative(spec.baysZ) };
}

/** Grid intersection name: letter (Z) then number (X), e.g. `B2`. */
export function node(ix: number, iz: number): string {
  return `${gridLetter(iz)}${ix + 1}`;
}

export class SpecError extends Error {}

/**
 * The bay that holds the point, named as slabs are (`A1-B2`). A point on a shared grid line
 * belongs to the bay with the lower index. Undefined outside the grid.
 */
export function bayOf(spec: FrameSpec, x: number, z: number): string | undefined {
  const { gridX, gridZ } = frameGrids(spec);
  const index = (grid: number[], v: number): number | undefined => {
    const last = grid.length - 1;
    if (!Number.isFinite(v) || v < (grid[0] ?? 0) || v > (grid[last] ?? 0)) return undefined;
    for (let i = 0; i < last; i++) {
      if (v <= (grid[i + 1] ?? 0)) return i;
    }
    return undefined;
  };
  const ix = index(gridX, x);
  const iz = index(gridZ, z);
  if (ix === undefined || iz === undefined) return undefined;
  return `${node(ix, iz)}-${node(ix + 1, iz + 1)}`;
}

/** Finished floor level of Level N, metres above ground. Level N is storey N. */
export function floorLevel(spec: FrameSpec, level: number): number {
  if (!Number.isInteger(level) || level < 0 || level > spec.storeyHeights.length) {
    throw new SpecError(`There is no Level ${level} in this building.`);
  }
  return frameLevels(spec)[level] ?? 0;
}

export function validateSpec(spec: FrameSpec): void {
  const positive = (v: number, what: string, min: number, max: number) => {
    if (!Number.isFinite(v) || v < min || v > max) {
      throw new SpecError(`${what} must be between ${min} and ${max} m`);
    }
  };
  if (spec.baysX.length < 1 || spec.baysX.length > 12) throw new SpecError('1 to 12 bays along the numbered grid');
  if (spec.baysZ.length < 1 || spec.baysZ.length > 12) throw new SpecError('1 to 12 bays along the lettered grid');
  if (spec.storeyHeights.length < 1 || spec.storeyHeights.length > 8) throw new SpecError('1 to 8 storeys');
  spec.baysX.forEach((b) => positive(b, 'Bay width', 1.5, 12));
  spec.baysZ.forEach((b) => positive(b, 'Bay width', 1.5, 12));
  spec.storeyHeights.forEach((h) => positive(h, 'Storey height', 2.4, 6));
  positive(spec.plinth, 'Plinth height', 0, 2);
  positive(spec.column.x, 'Column width', 0.2, 1.2);
  positive(spec.column.z, 'Column depth', 0.2, 1.2);
  positive(spec.beam.width, 'Beam width', 0.15, 0.8);
  positive(spec.beam.depth, 'Beam depth', 0.23, 1.2);
  positive(spec.slabThickness, 'Slab thickness', 0.1, 0.3);
  positive(spec.wallThickness, 'Wall thickness', 0.1, 0.35);
  const s = spec.stage;
  if (!Number.isInteger(s.castStoreys) || s.castStoreys < 0 || s.castStoreys > spec.storeyHeights.length) {
    throw new SpecError('Cast storeys must be between 0 and the number of storeys');
  }
  if (!SCAFFOLD_FACES.includes(s.scaffold)) throw new SpecError('Scaffold face must be none, front, rear, left or right');
  if (!Number.isInteger(s.brickworkStoreys) || s.brickworkStoreys < 0 || s.brickworkStoreys > s.castStoreys) {
    throw new SpecError('Brickwork cannot be ahead of the cast frame');
  }
}

/**
 * Build the list of elements that should be standing at the given stage.
 * Coordinates: X runs along the numbered grids, Z along the lettered grids, Y is up, the
 * origin is grid A1 at natural ground level.
 */
export function generateFrame(spec: FrameSpec): BuildingElement[] {
  validateSpec(spec);
  const { gridX, gridZ } = frameGrids(spec);
  const levels = frameLevels(spec);
  const nx = gridX.length;
  const nz = gridZ.length;
  const out: BuildingElement[] = [];
  const { stage } = spec;
  const storeys = spec.storeyHeights.length;
  const colSize = `${mm(spec.column.x)} × ${mm(spec.column.z)} mm`;
  const beamSize = `${mm(spec.beam.width)} × ${mm(spec.beam.depth)} mm`;
  const X = (i: number) => gridX[i] ?? 0;
  const Z = (i: number) => gridZ[i] ?? 0;
  const L = (i: number) => levels[i] ?? 0;

  const add = (
    kind: ElementKind,
    id: string,
    label: string,
    storey: number,
    grid: string,
    center: Vec3,
    size: Vec3,
    props: Record<string, string | number>,
  ) => {
    out.push({
      id,
      kind,
      label,
      storey,
      grid,
      center: center.map(round3) as Vec3,
      size: size.map(round3) as Vec3,
      props,
    });
  };

  // Plinth beams tie the columns at plinth level.
  if (stage.castStoreys > 0 || stage.columnsAbove) {
    const y = spec.plinth - spec.beam.depth / 2;
    const props = {
      Size: beamSize,
      ...given('Concrete', spec.concreteGrade),
      ...given('Steel', spec.steelGrade),
      ...given('Main bars', spec.beamBars),
      'Top level': `+${spec.plinth.toFixed(3)} m`,
    };
    for (let iz = 0; iz < nz; iz++) {
      for (let ix = 0; ix < nx - 1; ix++) {
        const grid = `${node(ix, iz)}-${node(ix + 1, iz)}`;
        const len = X(ix + 1) - X(ix);
        add('plinth_beam', `PB-${grid}`, `Plinth beam ${grid}`, 0, grid, [X(ix) + len / 2, y, Z(iz)], [len, spec.beam.depth, spec.beam.width], { ...props, Span: `${mm(len)} mm` });
      }
    }
    for (let ix = 0; ix < nx; ix++) {
      for (let iz = 0; iz < nz - 1; iz++) {
        const grid = `${node(ix, iz)}-${node(ix, iz + 1)}`;
        const len = Z(iz + 1) - Z(iz);
        add('plinth_beam', `PB-${grid}`, `Plinth beam ${grid}`, 0, grid, [X(ix), y, Z(iz) + len / 2], [spec.beam.width, spec.beam.depth, len], { ...props, Span: `${mm(len)} mm` });
      }
    }
  }

  const columnStoreys = Math.min(storeys, stage.castStoreys + (stage.columnsAbove ? 1 : 0));
  for (let s = 0; s < columnStoreys; s++) {
    const bottom = s === 0 ? 0 : L(s);
    const top = L(s + 1);
    for (let iz = 0; iz < nz; iz++) {
      for (let ix = 0; ix < nx; ix++) {
        const g = node(ix, iz);
        add('column', `COL-S${s}-${g}`, `Column ${g} · ${storeyName(s)}`, s, g, [X(ix), (bottom + top) / 2, Z(iz)], [spec.column.x, top - bottom, spec.column.z], {
          Size: colSize,
          ...given('Concrete', spec.concreteGrade),
          ...given('Steel', spec.steelGrade),
          ...given('Main bars', spec.columnBars),
          ...given('Ties', spec.columnTies),
          'Clear cover': '40 mm',
          'Top level': `+${top.toFixed(3)} m`,
        });
      }
    }
  }

  for (let s = 0; s < stage.castStoreys; s++) {
    const top = L(s + 1);
    const floor = storeyName(s + 1);
    const beamY = top - spec.beam.depth / 2;
    const beamProps = {
      Size: beamSize,
      ...given('Concrete', spec.concreteGrade),
      ...given('Steel', spec.steelGrade),
      ...given('Main bars', spec.beamBars),
      Stirrups: '8 mm @ 150 c/c',
      'Clear cover': '25 mm',
      'Top level': `+${top.toFixed(3)} m`,
    };
    for (let iz = 0; iz < nz; iz++) {
      for (let ix = 0; ix < nx - 1; ix++) {
        const grid = `${node(ix, iz)}-${node(ix + 1, iz)}`;
        const len = X(ix + 1) - X(ix);
        add('beam', `BM-S${s}-${grid}`, `Beam ${grid} · ${floor} level`, s, grid, [X(ix) + len / 2, beamY, Z(iz)], [len, spec.beam.depth, spec.beam.width], { ...beamProps, Span: `${mm(len)} mm` });
      }
    }
    for (let ix = 0; ix < nx; ix++) {
      for (let iz = 0; iz < nz - 1; iz++) {
        const grid = `${node(ix, iz)}-${node(ix, iz + 1)}`;
        const len = Z(iz + 1) - Z(iz);
        add('beam', `BM-S${s}-${grid}`, `Beam ${grid} · ${floor} level`, s, grid, [X(ix), beamY, Z(iz) + len / 2], [spec.beam.width, spec.beam.depth, len], { ...beamProps, Span: `${mm(len)} mm` });
      }
    }
    for (let iz = 0; iz < nz - 1; iz++) {
      for (let ix = 0; ix < nx - 1; ix++) {
        const grid = `${node(ix, iz)}-${node(ix + 1, iz + 1)}`;
        const lx = X(ix + 1) - X(ix);
        const lz = Z(iz + 1) - Z(iz);
        add('slab', `SLB-S${s}-${node(ix, iz)}`, `Slab bay ${grid} · ${floor}`, s, grid, [X(ix) + lx / 2, top - spec.slabThickness / 2, Z(iz) + lz / 2], [lx, spec.slabThickness, lz], {
          Thickness: `${mm(spec.slabThickness)} mm`,
          ...given('Concrete', spec.concreteGrade),
          ...given('Steel', spec.steelGrade),
          ...given('Bars', spec.slabBars),
          'Clear cover': '20 mm',
          'Top level': `+${top.toFixed(3)} m`,
          Bay: `${mm(lx)} × ${mm(lz)} mm`,
        });
      }
    }
  }

  // External brick infill, one panel per bay, with a window and a chajja over it on the long faces.
  for (let s = 0; s < stage.brickworkStoreys; s++) {
    const bottom = L(s);
    const height = L(s + 1) - spec.beam.depth - bottom;
    const y = bottom + height / 2;
    const t = spec.wallThickness;
    const wall = (grid: string, center: Vec3, size: Vec3, window: boolean, outward: Vec3) => {
      add('wall', `WAL-S${s}-${grid}`, `Brick wall ${grid} · ${storeyName(s)}`, s, grid, center, size, {
        Thickness: `${mm(t)} mm`,
        Masonry: 'Burnt clay brick, CM 1:6',
        Opening: window ? 'Window 1200 × 1200 mm, sill 900 mm' : 'None',
        Height: `${mm(height)} mm`,
      });
      if (window) {
        const proj = 0.6;
        const along = size[0] > size[2] ? 'x' : 'z';
        const cy = bottom + 0.9 + 1.2 + 0.05;
        const c: Vec3 = [center[0] + outward[0] * (t / 2 + proj / 2), cy, center[2] + outward[2] * (t / 2 + proj / 2)];
        const sz: Vec3 = along === 'x' ? [1.8, 0.1, proj] : [proj, 0.1, 1.8];
        add('chajja', `CHJ-S${s}-${grid}`, `Chajja over window ${grid} · ${storeyName(s)}`, s, grid, c, sz, {
          Projection: `${mm(proj)} mm`,
          Thickness: '100 mm',
          ...given('Concrete', spec.concreteGrade),
          Bars: '8 mm @ 150 c/c',
        });
      }
    };
    for (const iz of [0, nz - 1]) {
      const outward: Vec3 = [0, 0, iz === 0 ? -1 : 1];
      for (let ix = 0; ix < nx - 1; ix++) {
        const grid = `${node(ix, iz)}-${node(ix + 1, iz)}`;
        const len = X(ix + 1) - X(ix) - spec.column.x;
        wall(grid, [(X(ix) + X(ix + 1)) / 2, y, Z(iz)], [len, height, t], len >= 2.4, outward);
      }
    }
    for (const ix of [0, nx - 1]) {
      for (let iz = 0; iz < nz - 1; iz++) {
        const grid = `${node(ix, iz)}-${node(ix, iz + 1)}`;
        const len = Z(iz + 1) - Z(iz) - spec.column.z;
        wall(grid, [X(ix), y, (Z(iz) + Z(iz + 1)) / 2], [t, height, len], false, [ix === 0 ? -1 : 1, 0, 0]);
      }
    }
  }

  // Starter bars above the highest cast columns, waiting for the next lift.
  if (columnStoreys > 0 && columnStoreys < storeys) {
    const s = columnStoreys - 1;
    const base = L(s + 1);
    for (let iz = 0; iz < nz; iz++) {
      for (let ix = 0; ix < nx; ix++) {
        const g = node(ix, iz);
        add('starter_bars', `STB-S${s}-${g}`, `Starter bars, column ${g} · above ${storeyName(s)}`, s, g, [X(ix), base + 0.45, Z(iz)], [spec.column.x - 0.08, 0.9, spec.column.z - 0.08], {
          ...given('Bars', spec.columnBars),
          ...given('Steel', spec.steelGrade),
          'Lap length': '50 × bar diameter',
          Projection: '900 mm',
        });
      }
    }
  }

  // Edge protection on the working slab.
  if (stage.edgeProtection && stage.castStoreys > 0) {
    const s = stage.castStoreys - 1;
    const base = L(s + 1);
    const rail = (grid: string, center: Vec3, size: Vec3) =>
      add('guardrail', `GRD-S${s}-${grid}`, `Edge guardrail ${grid} · ${storeyName(s + 1)} slab`, s, grid, center, size, {
        'Top rail height': '1000 mm',
        'Mid rail': 'Yes',
        'Toe board': '150 mm',
        Type: 'Steel tube and coupler',
      });
    for (const iz of [0, nz - 1]) {
      for (let ix = 0; ix < nx - 1; ix++) {
        const grid = `${node(ix, iz)}-${node(ix + 1, iz)}`;
        const len = X(ix + 1) - X(ix);
        const off = iz === 0 ? -0.05 : 0.05;
        rail(grid, [X(ix) + len / 2, base + 0.55, Z(iz) + off], [len, 1.1, 0.06]);
      }
    }
    for (const ix of [0, nx - 1]) {
      for (let iz = 0; iz < nz - 1; iz++) {
        const grid = `${node(ix, iz)}-${node(ix, iz + 1)}`;
        const len = Z(iz + 1) - Z(iz);
        const off = ix === 0 ? -0.05 : 0.05;
        rail(grid, [X(ix) + off, base + 0.55, Z(iz) + len / 2], [0.06, 1.1, len]);
      }
    }
  }

  // Access scaffold along one face, one element per bay.
  if (stage.scaffold !== 'none' && columnStoreys > 0) {
    const top = L(columnStoreys) + 1.0;
    const props = {
      Type: 'Double scaffold',
      Width: '1000 mm',
      'Lift height': '1800 mm',
      'Working platform': 'Full-width planks with toe boards',
      'Tied to structure': 'Every second lift',
    };
    if (stage.scaffold === 'front' || stage.scaffold === 'rear') {
      const iz = stage.scaffold === 'front' ? nz - 1 : 0;
      const z = Z(iz) + (stage.scaffold === 'front' ? 1.1 : -1.1);
      for (let ix = 0; ix < nx - 1; ix++) {
        const grid = `${node(ix, iz)}-${node(ix + 1, iz)}`;
        const len = X(ix + 1) - X(ix);
        add('scaffold', `SCF-${grid}`, `Scaffold bay ${grid} · ${stage.scaffold} face`, 0, grid, [X(ix) + len / 2, top / 2, z], [len, top, 1.0], props);
      }
    } else {
      const ix = stage.scaffold === 'right' ? nx - 1 : 0;
      const x = X(ix) + (stage.scaffold === 'right' ? 1.1 : -1.1);
      for (let iz = 0; iz < nz - 1; iz++) {
        const grid = `${node(ix, iz)}-${node(ix, iz + 1)}`;
        const len = Z(iz + 1) - Z(iz);
        add('scaffold', `SCF-${grid}`, `Scaffold bay ${grid} · ${stage.scaffold} face`, 0, grid, [x, top / 2, Z(iz) + len / 2], [1.0, top, len], props);
      }
    }
  }

  // Props and shuttering standing on the working slab for the next pour.
  if (stage.castStoreys > 0 && stage.castStoreys < storeys) {
    const s = stage.castStoreys;
    const base = L(s);
    const height = L(s + 1) - spec.slabThickness - base;
    for (const key of stage.proppedBays) {
      const [a, b] = key.split(':').map(Number);
      const ix = a ?? -1;
      const iz = b ?? -1;
      if (!(ix >= 0 && ix < nx - 1 && iz >= 0 && iz < nz - 1)) continue;
      const grid = `${node(ix, iz)}-${node(ix + 1, iz + 1)}`;
      const lx = X(ix + 1) - X(ix);
      const lz = Z(iz + 1) - Z(iz);
      add('props', `PRP-S${s}-${node(ix, iz)}`, `Props and shuttering, bay ${grid} · ${storeyName(s)}`, s, grid, [X(ix) + lx / 2, base + height / 2, Z(iz) + lz / 2], [lx - 0.5, height, lz - 0.5], {
        Props: 'Adjustable steel props',
        Spacing: '900 mm both ways',
        Bracing: 'Horizontal ties at mid-height',
        Deck: '12 mm shuttering ply on runners',
      });
    }
  }

  return out;
}
