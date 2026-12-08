// Counts are sums over the rows of one result file, here and nowhere else (measurement.md, sections 1 and 7).
// A tally is worked out each time it is asked for. It is never written back into a file and never kept.
// Pure code: no `node:` import.
import { isPad, type ViewId } from './case.js';
import type { CaseRow, ResultFile } from './result.js';
import { median, percentile95 } from './stats.js';
import { INSIDE_SECONDS } from './structure.js';

export interface PlacementTally {
  cases: number;
  right: number;
  wrong: number;
  cannotPlace: number;
  broke: number;
  /** right plus wrong: a case that broke or was not placed is not answered. */
  answered: number;
  /** The distances (mm on the table) of the rows that carry one, in row order. */
  distances: number[];
  medianMm?: number;
  p95Mm?: number;
}

/** Rows of kind 'place' and 'broke'. With 'pads', only rows whose true_place is a pad (the Friday gate). */
export function tallyPlacement(rows: readonly CaseRow[], only?: 'pads'): PlacementTally {
  const t: PlacementTally = { cases: 0, right: 0, wrong: 0, cannotPlace: 0, broke: 0, answered: 0, distances: [] };
  for (const row of rows) {
    if (row.kind !== 'place' && row.kind !== 'broke') continue;
    if (only === 'pads' && (row.true_place === undefined || !isPad(row.true_place))) continue;
    t.cases += 1;
    if (row.kind === 'broke') {
      t.broke += 1;
      continue;
    }
    if (row.count === 'right') t.right += 1;
    else if (row.count === 'wrong') t.wrong += 1;
    else t.cannotPlace += 1;
    if (row.distanceMm !== undefined) t.distances.push(row.distanceMm);
  }
  t.answered = t.right + t.wrong;
  const medianMm = median(t.distances);
  const p95Mm = percentile95(t.distances);
  if (medianMm !== undefined) t.medianMm = medianMm;
  if (p95Mm !== undefined) t.p95Mm = p95Mm;
  return t;
}

export interface StructureTally {
  /** Rows of kind 'structure'. */
  views: number;
  /** Rows of kind 'broke'. */
  broke: number;
  /** The planted defects over all structure rows. */
  planted: number;
  caught: number;
  handed: number;
  passedWrongly: number;
  notChecked: number;
  notAssessed: number;
  /** Planted defects whose pass claimed only presence. */
  presenceClaims: number;
  sound: number;
  falseAlarms: number;
  times: { id: string; view: ViewId; seconds: number; costInr: number; inside: boolean }[];
  /** Views whose seconds are at most INSIDE_SECONDS. */
  inside: number;
}

export function tallyStructure(rows: readonly CaseRow[]): StructureTally {
  const t: StructureTally = {
    views: 0,
    broke: 0,
    planted: 0,
    caught: 0,
    handed: 0,
    passedWrongly: 0,
    notChecked: 0,
    notAssessed: 0,
    presenceClaims: 0,
    sound: 0,
    falseAlarms: 0,
    times: [],
    inside: 0,
  };
  for (const row of rows) {
    if (row.kind === 'broke') {
      t.broke += 1;
      continue;
    }
    if (row.kind !== 'structure') continue;
    t.views += 1;
    t.sound += row.sound;
    t.falseAlarms += row.falseAlarms.length;
    for (const d of row.planted) {
      t.planted += 1;
      if (d.claim === 'presence') t.presenceClaims += 1;
      switch (d.count) {
        case 'caught':
          t.caught += 1;
          break;
        case 'handed':
          t.handed += 1;
          break;
        case 'passed_wrongly':
          t.passedWrongly += 1;
          break;
        case 'not_checked':
          t.notChecked += 1;
          break;
        case 'not_assessed':
          t.notAssessed += 1;
          break;
      }
    }
    const inside = row.seconds <= INSIDE_SECONDS;
    if (inside) t.inside += 1;
    t.times.push({ id: row.id, view: row.view, seconds: row.seconds, costInr: row.costInr, inside });
  }
  return t;
}

export interface PlateTally {
  cases: number;
  right: number;
  wrong: number;
  refused: number;
  noAnswer: number;
  medianSeconds?: number;
  /** The median cost of the rows that carry one. */
  medianInr?: number;
}

/** Printed and household plates are never added together: one kind at a time. */
export function tallyPlates(rows: readonly CaseRow[], kind: 'printed' | 'household'): PlateTally {
  const t: PlateTally = { cases: 0, right: 0, wrong: 0, refused: 0, noAnswer: 0 };
  const seconds: number[] = [];
  const inr: number[] = [];
  for (const row of rows) {
    if (row.kind !== 'plate' || row.plate_kind !== kind) continue;
    t.cases += 1;
    if (row.count === 'right') t.right += 1;
    else if (row.count === 'wrong') t.wrong += 1;
    else if (row.count === 'refused') t.refused += 1;
    else t.noAnswer += 1;
    seconds.push(row.seconds);
    if (row.costInr !== undefined) inr.push(row.costInr);
  }
  const medianSeconds = median(seconds);
  const medianInr = median(inr);
  if (medianSeconds !== undefined) t.medianSeconds = medianSeconds;
  if (medianInr !== undefined) t.medianInr = medianInr;
  return t;
}

/** The distinct models of the structure and plate rows, in order of first use. */
export function modelsOf(file: ResultFile): string[] {
  const seen: string[] = [];
  for (const row of file.cases) {
    const model = row.kind === 'structure' || row.kind === 'plate' ? row.model : undefined;
    if (model !== undefined && !seen.includes(model)) seen.push(model);
  }
  return seen;
}

/** The planned ids that have no row and are not excluded. */
export function notRun(file: ResultFile): string[] {
  const done = new Set(file.cases.map((c) => c.id));
  const excluded = new Set(file.excluded.map((e) => e.id));
  return file.planned.filter((id) => !done.has(id) && !excluded.has(id));
}
