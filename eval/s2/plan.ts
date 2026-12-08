// Plans the rendered placement cases of S2 from a seed, with the truth worked out before any picture is drawn
// (measurement.md, section 1). Pure code: a case is kept or redrawn by the geometry of ./view.ts alone, never by the
// product's place code, its code finder or its pose solver, or the set would be picked by the thing it measures.
import { type Equipment, type Pad, padRect, signedInside, unitOnPad } from '../../shared/equipment.js';
import { SAMPLE_JOB } from '../../shared/place/sample.js';
import { boxOfUnit } from '../../server/photo/tabletop.js';
import { type CaseFile, GROUPS } from '../core/case.js';
import { outlineMmFromModel } from '../core/place.js';
import {
  FLOOR_EDGE_M,
  LINE_OFFSET_M,
  OFF_PAD_CLEAR_M,
  ON_PAD_JITTER_M,
  PAD_FIT_SLACK_M,
  S2_FOCAL35,
  S2_SIZE,
  S2_TOTAL,
  type S2Box,
  type S2View,
  TRIES,
  VIEW_RANGE,
  boxes,
  cameraOf,
  caseRandom,
  codeInView,
  floor,
  insideFloor,
  overlapsCode,
  pads,
  print,
} from './view.js';

export type S2Group = 'planned' | 'other' | 'off' | 'line';

/** One rendered case before its picture: which box, where on the Level 3 floor, seen from where, and the truth. */
export interface S2Plan {
  id: string;
  group: S2Group;
  /** The tag of the box the phone aims at, or 'none' for the table box that is on no order. */
  unit: string;
  /** A pad id, 'none' (off every pad) or 'line' (across a pad line). */
  true_place: string;
  box: S2Box;
  view: S2View;
}

/** After this many draws that fail on one line, the next line is tried. */
const LINE_DRAWS = 50;
/** The share of a line, in the middle, that a box on the line may be centred on. */
const LINE_MIDDLE = 0.6;

function equipmentOfSample(): Equipment {
  if (SAMPLE_JOB.equipment === undefined) throw new Error('The sample job has no equipment list.');
  return SAMPLE_JOB.equipment;
}
const equipment = equipmentOfSample();

type Random = () => number;
const uniform = (r: Random, lo: number, hi: number): number => lo + r() * (hi - lo);
const to3 = (v: number): number => Math.round(v * 1000) / 1000;
const to1 = (v: number): number => Math.round(v * 10) / 10;

const idOf = (n: number): string => `S2-${String(n).padStart(3, '0')}`;
/** The table box at index `i` (the table has seven), as a box with no place yet. */
function tableBox(i: number): { label: string; unit: string; size: [number, number, number] } {
  const b = boxes[i];
  if (b === undefined) throw new Error(`The sample job has no table box ${i}.`);
  return { label: b.label, unit: b.unit ?? 'none', size: b.size };
}

/** The view of a case: any draw is rounded before the camera is built, so that the case file redraws the same picture. */
function drawView(r: Random): S2View {
  return {
    onTableM: to3(uniform(r, VIEW_RANGE.onTableM[0], VIEW_RANGE.onTableM[1])),
    elevationDeg: to1(uniform(r, VIEW_RANGE.elevationDeg[0], VIEW_RANGE.elevationDeg[1])),
    azimuthDeg: to1(uniform(r, 0, 360)),
    rollDeg: to1(uniform(r, VIEW_RANGE.rollDeg[0], VIEW_RANGE.rollDeg[1])),
    ...S2_SIZE,
    focal35: S2_FOCAL35,
  };
}

/** A view for which the printed code is in the picture and in front of the box, or undefined after TRIES draws. */
function findView(r: Random, box: S2Box): S2View | undefined {
  for (let t = 0; t < TRIES; t++) {
    const view = drawView(r);
    if (codeInView(cameraOf(box, view), box)) return view;
  }
  return undefined;
}

/**
 * Draws positions with `place` (undefined when the draw is not allowed by the geometry) until one has a view.
 * After TRIES positions the case cannot be planned: nothing is written.
 */
function settle(id: string, r: Random, place: () => S2Box | undefined, rejected?: () => void): { box: S2Box; view: S2View } {
  for (let attempt = 0; attempt < TRIES; attempt++) {
    const box = place();
    if (box === undefined) continue;
    const view = findView(r, box);
    if (view !== undefined) return { box, view };
    rejected?.();
  }
  throw new Error(`${id}: no position and view found. Nothing was written.`);
}

function jittered(r: Random, from: S2Box): S2Box {
  return {
    ...from,
    size: [...from.size],
    x: to3(from.x + uniform(r, -ON_PAD_JITTER_M, ON_PAD_JITTER_M)),
    z: to3(from.z + uniform(r, -ON_PAD_JITTER_M, ON_PAD_JITTER_M)),
  };
}

function planned(id: string, i: number, r: Random): S2Plan {
  const padsWithUnit = pads.flatMap((pad) => {
    const unit = unitOnPad(equipment, pad.id);
    return unit === undefined ? [] : [{ pad, tag: unit.tag }];
  });
  const entry = padsWithUnit[i % padsWithUnit.length];
  if (entry === undefined) throw new Error('No Level 3 pad has a unit planned on it.');
  const set = boxOfUnit(equipment, entry.tag, entry.pad.id);
  const centred: S2Box = { label: entry.tag, size: set.size, x: set.x, z: set.z, alongZ: set.alongZ ?? false };
  const { box, view } = settle(id, r, () => jittered(r, centred));
  return { id, group: 'planned', unit: entry.tag, true_place: entry.pad.id, box, view };
}

/** The pairs of a Level 3 pad and a table box that stands on that pad without being planned for it and fits it. */
function otherPairs(): { pad: Pad; index: number }[] {
  const out: { pad: Pad; index: number }[] = [];
  for (const pad of pads) {
    const longer = Math.max(pad.sizeX, pad.sizeZ);
    const shorter = Math.min(pad.sizeX, pad.sizeZ);
    boxes.forEach((b, index) => {
      const planned = b.unit === undefined ? undefined : equipment.units.find((u) => u.tag === b.unit)?.pad;
      if (planned === pad.id) return;
      if (b.size[0] <= longer + PAD_FIT_SLACK_M && b.size[1] <= shorter + PAD_FIT_SLACK_M) out.push({ pad, index });
    });
  }
  return out;
}

function other(id: string, i: number, r: Random): S2Plan {
  const pairs = otherPairs();
  const pair = pairs[i % pairs.length];
  if (pair === undefined) throw new Error('No table box fits a Level 3 pad it is not planned for.');
  const t = tableBox(pair.index);
  const centred: S2Box = { label: t.label, size: t.size, x: pair.pad.x, z: pair.pad.z, alongZ: pair.pad.sizeZ > pair.pad.sizeX };
  const { box, view } = settle(id, r, () => jittered(r, centred));
  return { id, group: 'other', unit: t.unit, true_place: pair.pad.id, box, view };
}

function off(id: string, i: number, r: Random): S2Plan {
  const t = tableBox(i % boxes.length);
  const { box, view } = settle(id, r, () => {
    const alongZ = r() < 0.5;
    const box: S2Box = { label: t.label, size: t.size, x: to3(uniform(r, 0, floor.x)), z: to3(uniform(r, 0, floor.z)), alongZ };
    if (!insideFloor(box, FLOOR_EDGE_M)) return undefined;
    if (pads.some((p) => signedInside(padRect(p), box.x, box.z) > -OFF_PAD_CLEAR_M)) return undefined;
    if (overlapsCode(box)) return undefined;
    return box;
  });
  return { id, group: 'off', unit: t.unit, true_place: 'none', box, view };
}

/** A line a box can be set across: along X at a fixed z, or along Z at a fixed x, between `from` and `to`. */
interface Line {
  alongX: boolean;
  at: number;
  from: number;
  to: number;
}

/** The four edges of each Level 3 pad, then the middle line of every two pads that face each other across a gap under 1 m. */
export function padLines(): Line[] {
  const lines: Line[] = [];
  for (const p of pads) {
    const r = padRect(p);
    lines.push({ alongX: true, at: r.z0, from: r.x0, to: r.x1 });
    lines.push({ alongX: true, at: r.z1, from: r.x0, to: r.x1 });
    lines.push({ alongX: false, at: r.x0, from: r.z0, to: r.z1 });
    lines.push({ alongX: false, at: r.x1, from: r.z0, to: r.z1 });
  }
  for (let i = 0; i < pads.length; i++) {
    for (let j = i + 1; j < pads.length; j++) {
      const a = padRect(pads[i] as Pad);
      const b = padRect(pads[j] as Pad);
      const sharedX = [Math.max(a.x0, b.x0), Math.min(a.x1, b.x1)] as const;
      const sharedZ = [Math.max(a.z0, b.z0), Math.min(a.z1, b.z1)] as const;
      if (sharedX[1] > sharedX[0]) {
        const [lo, hi] = a.z1 <= b.z0 ? [a.z1, b.z0] : [b.z1, a.z0];
        if (hi > lo && hi - lo < 1) lines.push({ alongX: true, at: to3((lo + hi) / 2), from: sharedX[0], to: sharedX[1] });
      }
      if (sharedZ[1] > sharedZ[0]) {
        const [lo, hi] = a.x1 <= b.x0 ? [a.x1, b.x0] : [b.x1, a.x0];
        if (hi > lo && hi - lo < 1) lines.push({ alongX: false, at: to3((lo + hi) / 2), from: sharedZ[0], to: sharedZ[1] });
      }
    }
  }
  return lines;
}

function onLine(id: string, i: number, r: Random): S2Plan {
  const lines = padLines();
  const t = tableBox(i % boxes.length);
  let at = i % lines.length;
  let failed = 0;
  // A draw that fails, whether for its place or for its view, counts against the line; after LINE_DRAWS the next line is tried.
  const nextLineAfterTooMany = (): void => {
    if (++failed < LINE_DRAWS) return;
    failed = 0;
    at = (at + 1) % lines.length;
  };
  const { box, view } = settle(id, r, () => {
    const line = lines[at] as Line;
    const length = line.to - line.from;
    const along = to3(uniform(r, line.from + length * ((1 - LINE_MIDDLE) / 2), line.to - length * ((1 - LINE_MIDDLE) / 2)));
    const across = to3(line.at + uniform(r, -LINE_OFFSET_M, LINE_OFFSET_M));
    // The box's length runs along the line.
    const box: S2Box = { label: t.label, size: t.size, x: line.alongX ? along : across, z: line.alongX ? across : along, alongZ: !line.alongX };
    if (insideFloor(box, FLOOR_EDGE_M) && !overlapsCode(box)) return box;
    nextLineAfterTooMany();
    return undefined;
  }, nextLineAfterTooMany);
  return { id, group: 'line', unit: t.unit, true_place: 'line', box, view };
}

/**
 * The 200 cases of S2 for a seed, in order of id, in the four groups of GROUPS.S2. The seed is a whole number
 * chosen by the shooter; it has no default. The same seed gives the same cases.
 */
export function planS2(seed: number): S2Plan[] {
  if (!Number.isSafeInteger(seed)) throw new Error('The seed is a whole number. Nothing was written.');
  const plans: S2Plan[] = [];
  for (const [group, from, to] of GROUPS.S2) {
    for (let n = from; n <= to; n++) {
      const id = idOf(n);
      const r = caseRandom(seed, n);
      const i = n - from;
      plans.push(group === 'planned' ? planned(id, i, r) : group === 'other' ? other(id, i, r) : group === 'off' ? off(id, i, r) : onLine(id, i, r));
    }
  }
  if (plans.length !== S2_TOTAL) throw new Error(`The plan has ${plans.length} cases, not ${S2_TOTAL}. Nothing was written.`);
  return plans;
}

/** The case file of a plan: the truth in the ruler's frame and the description the picture is drawn from. */
export function toCaseFile(plan: S2Plan, seed: number): CaseFile {
  return {
    id: plan.id,
    unit: plan.unit,
    true_place: plan.true_place,
    true_spot_mm: outlineMmFromModel(print, plan.box.x, plan.box.z),
    render: { seed, group: plan.group, box: { ...plan.box, size: [...plan.box.size] }, view: { ...plan.view } },
  };
}
