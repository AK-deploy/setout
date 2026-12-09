// What each build said of the planted position and size defects of one view (the repair page).
// Read from the result files and from the planted defects; nothing here is typed in. Pure code: no `node:` import.
import { DEMO_DEFECTS, type Defect } from '../../shared/demo.js';
import type { FindingStatus } from '../../shared/findings.js';
import type { ViewId } from './case.js';
import type { BuildId } from './builds.js';
import type { ResultFile, StructureRow } from './result.js';
import type { DefectCount, PassClaim } from './structure.js';

/** The planted defects that are not 'missing': those that were shifted, then those that were resized (D02, D10, D03 today). */
export const REPAIR_DEFECTS: readonly Defect[] = [
  ...DEMO_DEFECTS.filter((d) => d.kind === 'shifted'),
  ...DEMO_DEFECTS.filter((d) => d.kind === 'resized'),
];

/** For a shifted defect, how far it was moved, in millimetres, rounded. */
export function shiftMm(defect: Defect): number | undefined {
  if (defect.kind !== 'shifted' || defect.shift === undefined) return undefined;
  const [x, y, z] = defect.shift;
  return Math.round(Math.hypot(x, y, z) * 1000);
}

export type RepairCell =
  | { kind: 'not_measured' }
  | { kind: 'not_in_view' }
  | { kind: 'said'; status: FindingStatus; confidence: number; claim: PassClaim; count: DefectCount };

export interface RepairRow {
  defect: Defect;
  before: RepairCell;
  after: RepairCell;
}

/** The structure row of the case `S1-${view}` in the first of these files that holds it. */
function structureRowOf(candidates: readonly ResultFile[], view: ViewId): StructureRow | undefined {
  const id = `S1-${view}`;
  let best: StructureRow | undefined;
  for (const f of candidates) {
    for (const c of f.cases) {
      if (c.kind !== 'structure' || c.id !== id) continue;
      if (best === undefined || c.at < best.at) best = c;
    }
  }
  return best;
}

function runnerRow(files: readonly ResultFile[], build: BuildId, view: ViewId): StructureRow | undefined {
  return structureRowOf(
    files.filter((f) => f.origin === 'runner' && f.label === undefined && f.build.id === build && f.set === 'S1'),
    view,
  );
}

/** Round 1 from the runner's file when it holds the view, else from a stored record of that build. */
function round1Row(files: readonly ResultFile[], view: ViewId): StructureRow | undefined {
  return (
    runnerRow(files, 'round1', view) ??
    structureRowOf(
      files.filter((f) => f.origin === 'stored_check' && f.build.id === 'round1'),
      view,
    )
  );
}

function cellOf(row: StructureRow | undefined, defect: Defect): RepairCell {
  if (row === undefined) return { kind: 'not_measured' };
  const said = row.planted.find((d) => d.defectId === defect.id);
  if (said === undefined) return { kind: 'not_in_view' };
  return { kind: 'said', status: said.status, confidence: said.confidence, claim: said.claim, count: said.count };
}

export function repairRows(files: readonly ResultFile[], view: ViewId): RepairRow[] {
  const before = round1Row(files, view);
  const after = runnerRow(files, 'final', view);
  return REPAIR_DEFECTS.map((defect) => ({ defect, before: cellOf(before, defect), after: cellOf(after, defect) }));
}

const counts = (cell: RepairCell, count: DefectCount): boolean => cell.kind === 'said' && cell.count === count;

/** How many the first build passed wrongly, and whether the final build's own rows show it no longer claims them. */
export function repairLead(rows: readonly RepairRow[]): { passed: number; stopsClaiming: boolean } {
  const wrong = rows.filter((r) => counts(r.before, 'passed_wrongly'));
  return { passed: wrong.length, stopsClaiming: wrong.length > 0 && wrong.every((r) => counts(r.after, 'not_checked')) };
}
