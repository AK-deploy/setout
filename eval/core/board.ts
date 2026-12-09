// The table of measurement.md section 4: eleven rows by three builds, worked out from the result files each time.
// A cell holds only what a tally of rows gives. No constant, default or sample figure is written here, and nothing is stored back.
// The words of the page are in eval/core/words.ts. Pure code, safe in a browser: no `node:` import, nothing from server/.
import { BUILD_IDS, NOT_PLANNED, type BuildId, type ResultSet } from './builds.js';
import type { ViewId } from './case.js';
import { isBoardFile, type ResultFile } from './result.js';
import type { SealFile } from './seal.js';
import { countRange, type Range } from './stats.js';
import { modelsOf, notRun, tallyPlacement, tallyPlates, tallyStructure } from './tally.js';
import type { BOARD_WORDS } from './words.js';

export type RowId =
  | 'stills_wrong'
  | 'stills_cannot'
  | 'stills_distance'
  | 'rendered_wrong'
  | 'rendered_cannot'
  | 'structure_wrong'
  | 'structure_others'
  | 'structure_alarms'
  | 'structure_time'
  | 'plates_printed'
  | 'plates_household';

/** The rows in the order of measurement.md section 4. */
export const BOARD_ROWS: readonly { id: RowId; set: ResultSet; words: keyof typeof BOARD_WORDS }[] = [
  { id: 'stills_wrong', set: 'S3', words: 'rowStillsWrong' },
  { id: 'stills_cannot', set: 'S3', words: 'rowStillsCannot' },
  { id: 'stills_distance', set: 'S3', words: 'rowStillsDistance' },
  { id: 'rendered_wrong', set: 'S2', words: 'rowRenderedWrong' },
  { id: 'rendered_cannot', set: 'S2', words: 'rowRenderedCannot' },
  { id: 'structure_wrong', set: 'S1', words: 'rowStructureWrong' },
  { id: 'structure_others', set: 'S1', words: 'rowStructureOthers' },
  { id: 'structure_alarms', set: 'S1', words: 'rowStructureAlarms' },
  { id: 'structure_time', set: 'S1', words: 'rowStructureTime' },
  { id: 'plates_printed', set: 'S3-plates', words: 'rowPlatesPrinted' },
  { id: 'plates_household', set: 'S3-plates', words: 'rowPlatesHousehold' },
];

export type Cell =
  | { kind: 'not_measured' }
  | { kind: 'could_not_be_asked' }
  | { kind: 'not_planned' }
  | { kind: 'count'; k: number; n: number; of: 'answered' | 'cases' | 'planted' | 'sound'; range: Range }
  | { kind: 'distance'; n: number; medianMm: number; p95Mm: number }
  | {
      kind: 'others';
      notChecked: number;
      caught: number;
      handed: number;
      notAssessed: number;
      presenceClaims: number;
    }
  | {
      kind: 'time';
      inside: number;
      views: { id: string; view: ViewId; seconds: number; costInr: number }[];
    }
  | { kind: 'plates'; right: number; wrong: number; refused: number; noAnswer: number; n: number };

/** One case of a board file that is not in a count: it broke, it was seen early, or it was planned and not run. */
export interface Listed {
  id: string;
  build: BuildId;
  set: ResultSet;
  why: 'broke' | 'seen_early' | 'not_run';
  detail?: string;
}

/** What the Round 1 build did on a view of the structure, from a stored check (never from a cell). */
export interface Round1Record {
  view: ViewId;
  at: string;
  passedWrongly: number;
  planted: number;
  /** The confidences of the planted defects it passed wrongly, in order of n. */
  confidences: number[];
}

export interface Board {
  builds: { id: BuildId; commit?: string; committedAt?: string }[];
  rows: { id: RowId; cells: Record<BuildId, Cell> }[];
  record?: Round1Record;
  models: string[];
  listed: Listed[];
  seal?: SealFile;
  anySealedRun: boolean;
}

function count(k: number, n: number, of: 'answered' | 'cases' | 'planted' | 'sound'): Cell {
  return { kind: 'count', k, n, of, range: countRange(k, n) };
}

/** The cell of a row from the one file that fills it. The file has rows, and it could be asked. */
function cellOf(id: RowId, file: ResultFile): Cell {
  switch (id) {
    case 'stills_wrong':
    case 'rendered_wrong': {
      const t = tallyPlacement(file.cases);
      return count(t.wrong, t.answered, 'answered');
    }
    case 'stills_cannot':
    case 'rendered_cannot': {
      const t = tallyPlacement(file.cases);
      return count(t.cannotPlace, t.cases, 'cases');
    }
    case 'stills_distance': {
      const t = tallyPlacement(file.cases);
      if (t.medianMm === undefined || t.p95Mm === undefined) return { kind: 'not_measured' };
      return { kind: 'distance', n: t.distances.length, medianMm: t.medianMm, p95Mm: t.p95Mm };
    }
    case 'structure_wrong': {
      const t = tallyStructure(file.cases);
      return count(t.passedWrongly, t.planted, 'planted');
    }
    case 'structure_others': {
      const t = tallyStructure(file.cases);
      return {
        kind: 'others',
        notChecked: t.notChecked,
        caught: t.caught,
        handed: t.handed,
        notAssessed: t.notAssessed,
        presenceClaims: t.presenceClaims,
      };
    }
    case 'structure_alarms': {
      const t = tallyStructure(file.cases);
      return count(t.falseAlarms, t.sound, 'sound');
    }
    case 'structure_time': {
      const t = tallyStructure(file.cases);
      return {
        kind: 'time',
        inside: t.inside,
        views: t.times.map((v) => ({ id: v.id, view: v.view, seconds: v.seconds, costInr: v.costInr })),
      };
    }
    case 'plates_printed':
    case 'plates_household': {
      const t = tallyPlates(file.cases, id === 'plates_printed' ? 'printed' : 'household');
      if (t.cases === 0) return { kind: 'not_measured' };
      return { kind: 'plates', right: t.right, wrong: t.wrong, refused: t.refused, noAnswer: t.noAnswer, n: t.cases };
    }
  }
}

function cell(files: readonly ResultFile[], build: BuildId, id: RowId, set: ResultSet): Cell {
  const file = files.find((f) => isBoardFile(f) && f.build.id === build && f.set === set);
  if (file === undefined) return NOT_PLANNED[build].includes(set) ? { kind: 'not_planned' } : { kind: 'not_measured' };
  if (!file.canAsk) return { kind: 'could_not_be_asked' };
  if (file.cases.length === 0) return { kind: 'not_measured' };
  return cellOf(id, file);
}

/** The earliest stored check of the Round 1 build that holds a structure row. */
function round1Record(files: readonly ResultFile[]): Round1Record | undefined {
  let best: Round1Record | undefined;
  for (const f of files) {
    if (f.origin !== 'stored_check' || f.build.id !== 'round1') continue;
    const row = f.cases.find((c) => c.kind === 'structure');
    if (row === undefined || row.kind !== 'structure') continue;
    if (best !== undefined && best.at <= row.at) continue;
    const wrong = row.planted.filter((d) => d.count === 'passed_wrongly').sort((a, b) => a.n - b.n);
    best = {
      view: row.view,
      at: row.at,
      passedWrongly: wrong.length,
      planted: row.planted.length,
      confidences: wrong.map((d) => d.confidence),
    };
  }
  return best;
}

function listedOf(file: ResultFile, build: BuildId): Listed[] {
  const out: Listed[] = [];
  for (const row of file.cases) {
    if (row.kind === 'broke') out.push({ id: row.id, build, set: file.set, why: 'broke', detail: row.message });
  }
  for (const e of file.excluded) out.push({ id: e.id, build, set: file.set, why: 'seen_early', detail: e.reason });
  for (const id of notRun(file)) out.push({ id, build, set: file.set, why: 'not_run' });
  return out;
}

export function buildBoard(files: readonly ResultFile[], seal?: SealFile): Board {
  const boardFiles = files.filter(isBoardFile);
  const builds = BUILD_IDS.map((id) => {
    // A date belongs to a build only when a sealed run of it is on the board: an open run stamps nothing.
    const stamp = boardFiles.find((f) => f.build.id === id)?.build;
    return stamp === undefined ? { id } : { id, commit: stamp.commit, committedAt: stamp.committedAt };
  });
  const rows = BOARD_ROWS.map((row) => {
    const cells = {} as Record<BuildId, Cell>;
    for (const build of BUILD_IDS) cells[build] = cell(files, build, row.id, row.set);
    return { id: row.id, cells };
  });
  const models: string[] = [];
  for (const f of boardFiles) {
    if (f.set !== 'S1' && f.set !== 'S3-plates') continue;
    for (const m of modelsOf(f)) if (!models.includes(m)) models.push(m);
  }
  const listed: Listed[] = [];
  for (const f of boardFiles) {
    if (!f.canAsk) continue;
    listed.push(...listedOf(f, f.build.id as BuildId));
  }
  const record = round1Record(files);
  return {
    builds,
    rows,
    ...(record === undefined ? {} : { record }),
    models,
    listed,
    ...(seal === undefined ? {} : { seal }),
    anySealedRun: boardFiles.some((f) => f.cases.length > 0),
  };
}
