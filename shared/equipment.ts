import { z } from 'zod';
import type { FrameSpec } from './frame.js';
import { SpecError, bayOf, floorLevel, frameGrids, node } from './frame.js';
import type { BuildingElement, EquipmentKind } from './types.js';
import { levelName } from './types.js';

/** A room of the equipment list: the bays of one level that it covers. */
export interface Room {
  name: string;
  nameHi?: string;
  level: number;
  /** Bays of that level, named as slabs are: 'A1-B2'. */
  bays: string[];
}

/** A plinth the unit stands on. Centre and size are in metres. */
export interface Pad {
  id: string;
  level: number;
  /** Centre, metres from grid A1. */
  x: number;
  z: number;
  sizeX: number;
  sizeZ: number;
  /** Height of the plinth above the floor, metres. */
  height: number;
}

/** A planned unit. Its serial number is not here: serials live in the buyer's order lines. */
export interface Unit {
  tag: string;
  what?: string;
  whatHi?: string;
  model: string;
  length: number;
  width: number;
  height: number;
  /** Id of the pad it is planned for. */
  pad?: string;
  /** Ids of its records, as the buyer writes them. */
  orderLine?: string;
  submittal?: string;
  delivery?: string;
  activity?: string;
}

export interface Equipment {
  rooms: Room[];
  pads: Pad[];
  units: Unit[];
}

export interface FloorSheetPlacement {
  level: number;
  /** Where the centre of the printed code lies on that floor, metres from grid A1. */
  codeX: number;
  codeZ: number;
}

export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

const ID = /^[A-Z][A-Z0-9]{0,5}-[0-9]{1,4}$/;
const BAY = /^[A-Z]{1,2}[0-9]{1,2}-[A-Z]{1,2}[0-9]{1,2}$/;
const level = z.number().int().min(0).max(8);
const text60 = z.string().max(60);

export const EquipmentSchema = z.object({
  rooms: z
    .array(
      z.object({
        name: z.string().min(1).max(60),
        nameHi: text60.optional(),
        level,
        bays: z.array(z.string().regex(BAY)),
      }),
    )
    .max(50),
  pads: z
    .array(
      z.object({
        id: z.string().regex(ID),
        level,
        x: z.number(),
        z: z.number(),
        sizeX: z.number().min(0.3).max(20),
        sizeZ: z.number().min(0.3).max(20),
        height: z.number().min(0).max(0.6),
      }),
    )
    .max(200),
  units: z
    .array(
      z.object({
        tag: z.string().regex(ID),
        what: text60.optional(),
        whatHi: text60.optional(),
        model: z.string().min(1).max(40),
        length: z.number().min(0.2).max(20),
        width: z.number().min(0.2).max(20),
        height: z.number().min(0.2).max(20),
        pad: z.string().regex(ID).optional(),
        orderLine: text60.optional(),
        submittal: text60.optional(),
        delivery: text60.optional(),
        activity: text60.optional(),
      }),
    )
    .max(200),
});

export const FloorSheetPlacementSchema = z.object({
  level,
  codeX: z.number(),
  codeZ: z.number(),
});

/**
 * Raised for an equipment list that cannot be built. It extends SpecError on purpose: the server
 * and the MCP tools already answer a SpecError with 400 `bad_project`.
 */
export class EquipmentError extends SpecError {}

const EPS = 1e-9;
const round3 = (n: number) => Math.round(n * 1000) / 1000;
const mm = (m: number) => Math.round(m * 1000);
/** Metres with at least one decimal and at most two: 4.5, 2.0, 1.25. */
const metres = (m: number) => {
  const s = String(Math.round(m * 100) / 100);
  return s.includes('.') ? s : `${s}.0`;
};

export function padRect(pad: Pad): Rect {
  return { x0: pad.x - pad.sizeX / 2, x1: pad.x + pad.sizeX / 2, z0: pad.z - pad.sizeZ / 2, z1: pad.z + pad.sizeZ / 2 };
}

/** The unit's footprint, centred on its pad, the unit's length along the pad's longer side. */
export function unitFootprint(pad: Pad, unit: Unit): Rect {
  const alongX = pad.sizeX >= pad.sizeZ;
  const dx = alongX ? unit.length : unit.width;
  const dz = alongX ? unit.width : unit.length;
  return { x0: pad.x - dx / 2, x1: pad.x + dx / 2, z0: pad.z - dz / 2, z1: pad.z + dz / 2 };
}

/** Positive inside: the distance to the nearest edge. Negative outside: minus the distance to the rectangle. */
export function signedInside(rect: Rect, x: number, z: number): number {
  const dx = Math.max(rect.x0 - x, 0, x - rect.x1);
  const dz = Math.max(rect.z0 - z, 0, z - rect.z1);
  if (dx > 0 || dz > 0) return -Math.hypot(dx, dz);
  return Math.min(x - rect.x0, rect.x1 - x, z - rect.z0, rect.z1 - z);
}

export function padsOnLevel(equipment: Equipment, level: number): Pad[] {
  return equipment.pads.filter((p) => p.level === level);
}

export function unitOnPad(equipment: Equipment, padId: string): Unit | undefined {
  return equipment.units.find((u) => u.pad === padId);
}

export function padById(equipment: Equipment, id: string): Pad | undefined {
  return equipment.pads.find((p) => p.id === id);
}

export function roomAt(spec: FrameSpec, equipment: Equipment, level: number, x: number, z: number): Room | undefined {
  const bay = bayOf(spec, x, z);
  if (bay === undefined) return undefined;
  return equipment.rooms.find((r) => r.level === level && r.bays.includes(bay));
}

const overlaps = (a: Rect, b: Rect) => a.x0 < b.x1 - EPS && b.x0 < a.x1 - EPS && a.z0 < b.z1 - EPS && b.z0 < a.z1 - EPS;

export function validateEquipment(spec: FrameSpec, equipment: Equipment): void {
  const { gridX, gridZ } = frameGrids(spec);
  const maxX = gridX[gridX.length - 1] ?? 0;
  const maxZ = gridZ[gridZ.length - 1] ?? 0;

  const padIds = new Set<string>();
  for (const pad of equipment.pads) {
    if (padIds.has(pad.id)) throw new EquipmentError(`Pad ${pad.id} is in the list twice.`);
    padIds.add(pad.id);
  }

  const tags = new Set<string>();
  for (const unit of equipment.units) {
    if (tags.has(unit.tag)) throw new EquipmentError(`Unit ${unit.tag} is in the list twice.`);
    tags.add(unit.tag);
  }

  for (const pad of equipment.pads) {
    if (pad.level < 0 || pad.level > spec.stage.castStoreys) {
      throw new EquipmentError(`Pad ${pad.id} is on ${levelName(pad.level)}, but the frame is cast to ${levelName(spec.stage.castStoreys)}.`);
    }
  }

  for (const pad of equipment.pads) {
    const r = padRect(pad);
    if (r.x0 < -EPS || r.z0 < -EPS || r.x1 > maxX + EPS || r.z1 > maxZ + EPS) {
      throw new EquipmentError(`Pad ${pad.id} reaches outside the building grid.`);
    }
  }

  for (const pad of equipment.pads) {
    const r = padRect(pad);
    for (let iz = 0; iz < gridZ.length; iz++) {
      for (let ix = 0; ix < gridX.length; ix++) {
        const cx = gridX[ix] ?? 0;
        const cz = gridZ[iz] ?? 0;
        const col: Rect = { x0: cx - spec.column.x / 2, x1: cx + spec.column.x / 2, z0: cz - spec.column.z / 2, z1: cz + spec.column.z / 2 };
        if (overlaps(r, col)) throw new EquipmentError(`Pad ${pad.id} stands on column ${node(ix, iz)}.`);
      }
    }
  }

  for (let i = 0; i < equipment.pads.length; i++) {
    for (let j = i + 1; j < equipment.pads.length; j++) {
      const a = equipment.pads[i] as Pad;
      const b = equipment.pads[j] as Pad;
      if (a.level === b.level && overlaps(padRect(a), padRect(b))) throw new EquipmentError(`Pads ${a.id} and ${b.id} overlap.`);
    }
  }

  for (const unit of equipment.units) {
    if (unit.pad !== undefined && !padIds.has(unit.pad)) {
      throw new EquipmentError(`Unit ${unit.tag} is planned for pad ${unit.pad}, which is not in the list.`);
    }
  }

  const planned = new Map<string, string>();
  for (const unit of equipment.units) {
    if (unit.pad === undefined) continue;
    const first = planned.get(unit.pad);
    if (first !== undefined) throw new EquipmentError(`Pad ${unit.pad} has two planned units: ${first} and ${unit.tag}.`);
    planned.set(unit.pad, unit.tag);
  }

  for (const unit of equipment.units) {
    const pad = unit.pad === undefined ? undefined : padById(equipment, unit.pad);
    if (!pad) continue;
    const f = unitFootprint(pad, unit);
    const p = padRect(pad);
    if (f.x0 < p.x0 - EPS || f.x1 > p.x1 + EPS || f.z0 < p.z0 - EPS || f.z1 > p.z1 + EPS) {
      throw new EquipmentError(`Unit ${unit.tag} is larger than pad ${pad.id}.`);
    }
  }

  for (const unit of equipment.units) {
    const pad = unit.pad === undefined ? undefined : padById(equipment, unit.pad);
    if (!pad) continue;
    const storey = spec.storeyHeights[pad.level];
    if (storey === undefined) continue;
    if (pad.height + unit.height > storey - spec.beam.depth + EPS) {
      throw new EquipmentError(`Unit ${unit.tag} is taller than ${levelName(pad.level)} allows.`);
    }
  }

  const grid = new Set<string>();
  for (let iz = 0; iz < gridZ.length - 1; iz++) {
    for (let ix = 0; ix < gridX.length - 1; ix++) grid.add(`${node(ix, iz)}-${node(ix + 1, iz + 1)}`);
  }
  const owner = new Map<string, string>();
  for (const room of equipment.rooms) {
    for (const bay of room.bays) {
      if (!grid.has(bay)) throw new EquipmentError(`Room ${room.name} names bay ${bay}, which is not on the grid.`);
      const key = `${room.level}:${bay}`;
      const other = owner.get(key);
      if (other !== undefined) {
        throw new EquipmentError(`Bay ${bay} of ${levelName(room.level)} is in two rooms: ${other} and ${room.name}.`);
      }
      owner.set(key, room.name);
    }
  }
}

export type EquipmentElement = Omit<BuildingElement, 'kind'> & { kind: EquipmentKind };

/** One box per pad, then one per unit that has a pad, both in list order. */
export function equipmentElements(spec: FrameSpec, equipment: Equipment): EquipmentElement[] {
  const out: EquipmentElement[] = [];
  const r3 = (v: [number, number, number]): [number, number, number] => [round3(v[0]), round3(v[1]), round3(v[2])];

  for (const pad of equipment.pads) {
    const floor = floorLevel(spec, pad.level);
    const room = roomAt(spec, equipment, pad.level, pad.x, pad.z);
    const unit = unitOnPad(equipment, pad.id);
    const props: Record<string, string | number> = { Pad: pad.id, Level: levelName(pad.level) };
    if (room) props.Room = room.name;
    props.Size = `${mm(pad.sizeX)} × ${mm(pad.sizeZ)} mm`;
    if (unit) props['Planned unit'] = unit.tag;
    out.push({
      id: `PAD-${pad.id}`,
      kind: 'pad',
      label: `Pad ${pad.id}, ${levelName(pad.level)}`,
      storey: pad.level,
      grid: bayOf(spec, pad.x, pad.z) ?? '',
      center: r3([pad.x, floor + pad.height / 2, pad.z]),
      size: r3([pad.sizeX, pad.height, pad.sizeZ]),
      props,
    });
  }

  for (const unit of equipment.units) {
    const pad = unit.pad === undefined ? undefined : padById(equipment, unit.pad);
    if (!pad) continue;
    const floor = floorLevel(spec, pad.level);
    const f = unitFootprint(pad, unit);
    const props: Record<string, string | number> = { Tag: unit.tag };
    if (unit.what) props.What = unit.what;
    props.Model = unit.model;
    props['Planned pad'] = pad.id;
    props.Level = levelName(pad.level);
    props.Size = `${metres(unit.length)} × ${metres(unit.width)} × ${metres(unit.height)} m`;
    if (unit.orderLine) props['Order line'] = unit.orderLine;
    if (unit.delivery) props.Delivery = unit.delivery;
    if (unit.submittal) props.Submittal = unit.submittal;
    if (unit.activity) props['P6 activity'] = unit.activity;
    out.push({
      id: `UNIT-${unit.tag}`,
      kind: 'unit',
      label: `${unit.tag}${unit.what ? `, ${unit.what}` : ''}, pad ${pad.id}, ${levelName(pad.level)}`,
      storey: pad.level,
      grid: bayOf(spec, pad.x, pad.z) ?? '',
      center: r3([pad.x, floor + pad.height + unit.height / 2, pad.z]),
      size: r3([f.x1 - f.x0, unit.height, f.z1 - f.z0]),
      props,
    });
  }
  return out;
}
