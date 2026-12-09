import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { boardText } from '../board-text.js';
import { loadAllResults } from '../io/results.js';
import { BOARD_ROWS, buildBoard, type Cell } from './board.js';
import { BUILD_IDS, type BuildId, type ResultSet } from './builds.js';
import type { DefectRow } from './structure.js';
import type { CaseRow, PlacementRow, PlateRow, ResultFile, StructureRow } from './result.js';
import type { SealFile } from './seal.js';
import { BOARD_WORDS } from './words.js';

const AT = '2026-12-14T09:00:00.000Z';

function file(build: BuildId, set: ResultSet, cases: CaseRow[], extra: Partial<ResultFile> = {}): ResultFile {
  return {
    format: 1,
    origin: 'runner',
    build: { id: build, commit: `${build}-commit`, committedAt: '2026-12-01T00:00:00.000Z', dirty: false },
    set,
    half: 'sealed',
    casesSha256: 'a'.repeat(64),
    planned: cases.map((c) => c.id),
    excluded: [],
    canAsk: true,
    sessions: [],
    cases,
    ...extra,
  };
}

function place(id: string, count: PlacementRow['count'], distanceMm?: number): PlacementRow {
  return {
    kind: 'place',
    id,
    at: AT,
    seconds: 2,
    true_place: 'P-1',
    status: count === 'cannot_place' ? 'cannot_place' : 'placed',
    ...(distanceMm === undefined ? {} : { distanceMm }),
    count,
  };
}

const broke = (id: string): CaseRow => ({ kind: 'broke', id, at: AT, seconds: 0.4, message: 'The server answered 500.' });

function defect(n: number, count: DefectRow['count'], confidence = 0.8, claim: DefectRow['claim'] = 'everything'): DefectRow {
  return {
    defectId: `D0${n}`,
    elementId: `C${n}`,
    defect: 'shifted',
    n,
    status: 'shifted',
    confidence,
    secondLook: 'none',
    handoff: false,
    claim,
    count,
  };
}

function structure(id: string, view: StructureRow['view'], seconds: number, planted: DefectRow[], model = 'm-1', at = AT): StructureRow {
  return {
    kind: 'structure',
    id,
    at,
    seconds,
    view,
    runId: `run-${id}`,
    model,
    calls: 2,
    costInr: 4,
    serverMs: 1000,
    elements: 10,
    sound: 7,
    planted,
    falseAlarms: [{ n: 9, elementId: 'B1', status: 'different', confidence: 0.4 }],
    plantedNotInCheck: [],
    warnings: 0,
  };
}

function plate(id: string, plate_kind: PlateRow['plate_kind'], count: PlateRow['count']): PlateRow {
  return { kind: 'plate', id, at: AT, seconds: 5, plate_kind, true_record: 'R', shown: [], model: 'm-p', count };
}

/** 3 right, 1 wrong, 1 cannot place, 1 broke; distances 2, 4 and 9. */
function stills(wrong: PlacementRow['count'] = 'wrong'): CaseRow[] {
  return [
    place('S3-002', 'right', 2),
    place('S3-003', 'right', 4),
    place('S3-006', 'right', 9),
    place('S3-007', wrong),
    place('S3-010', 'cannot_place'),
    broke('S3-011'),
  ];
}

const cellsOf = (board: ReturnType<typeof buildBoard>) =>
  Object.fromEntries(board.rows.map((r) => [r.id, r.cells])) as Record<string, Record<BuildId, Cell>>;

describe('board', () => {
  it('with no result file, no cell is measured', () => {
    const board = buildBoard([]);
    expect(board.rows.map((r) => r.id)).toEqual([
      'stills_wrong',
      'stills_cannot',
      'stills_distance',
      'rendered_wrong',
      'rendered_cannot',
      'structure_wrong',
      'structure_others',
      'structure_alarms',
      'structure_time',
      'plates_printed',
      'plates_household',
    ]);
    expect(board.rows.map((r) => r.id)).toEqual(BOARD_ROWS.map((r) => r.id));
    expect(board.builds.map((b) => b.id)).toEqual(['round1', 'r2-start', 'final']);
    for (const row of board.rows) {
      for (const build of BUILD_IDS) {
        const structureOfR2 = row.id.startsWith('structure_') && build === 'r2-start';
        expect(row.cells[build]).toEqual({ kind: structureOfR2 ? 'not_planned' : 'not_measured' });
      }
    }
    expect(board.record).toBeUndefined();
    expect(board.seal).toBeUndefined();
    expect(board.models).toEqual([]);
    expect(board.listed).toEqual([]);
    expect(board.anySealedRun).toBe(false);
  });

  it('a sealed run fills its cells and no other', () => {
    const empty = cellsOf(buildBoard([]));
    const board = buildBoard([file('final', 'S3', stills())]);
    const cells = cellsOf(board);
    expect(cells.stills_wrong!.final).toEqual({ kind: 'count', k: 1, n: 4, of: 'answered', range: { kind: 'between', low: 5, high: 70 } });
    expect(cells.stills_cannot!.final).toMatchObject({ kind: 'count', k: 1, n: 6, of: 'cases' });
    expect(cells.stills_distance!.final).toEqual({ kind: 'distance', n: 3, medianMm: 4, p95Mm: 9 });
    for (const row of board.rows) {
      for (const build of BUILD_IDS) {
        if (build === 'final' && ['stills_wrong', 'stills_cannot', 'stills_distance'].includes(row.id)) continue;
        expect(row.cells[build]).toEqual(empty[row.id]![build]);
      }
    }
    expect(board.anySealedRun).toBe(true);
    expect(board.builds[2]).toEqual({ id: 'final', commit: 'final-commit', committedAt: '2026-12-01T00:00:00.000Z' });
    expect(board.builds[0]).toEqual({ id: 'round1' });
  });

  it('an open run, a labelled run, a working run and a stored record fill nothing', () => {
    const empty = buildBoard([]);
    const open = file('final', 'S3', stills(), { half: 'open' });
    const labelled = file('final', 'S3', stills(), { label: 'claude' });
    const working = file('final', 'S3', stills());
    working.build = { id: 'working', commit: 'w', committedAt: AT, dirty: true };
    const stored = file('final', 'S3', stills(), { origin: 'stored_check' });
    for (const f of [open, labelled, working, stored]) {
      const board = buildBoard([f]);
      expect(board.rows).toEqual(empty.rows);
      expect(board.anySealedRun).toBe(false);
      expect(board.listed).toEqual([]);
    }
  });

  it('a build that could not be asked says so', () => {
    const f = file('round1', 'S3', [], { canAsk: false, cannotAskWhy: 'It has no such question.' });
    const cells = cellsOf(buildBoard([f]));
    for (const id of ['stills_wrong', 'stills_cannot', 'stills_distance']) {
      expect(cells[id]!.round1).toEqual({ kind: 'could_not_be_asked' });
    }
    expect(cells.stills_wrong!.final).toEqual({ kind: 'not_measured' });
  });

  it('changing one row changes the cell', () => {
    const cells = cellsOf(buildBoard([file('final', 'S3', stills('right'))]));
    expect(cells.stills_wrong!.final).toEqual({ kind: 'count', k: 0, n: 4, of: 'answered', range: { kind: 'at_most', percent: 53 } });
  });

  it('a placement file with no distance has no distance cell, and rendered rows read S2 only', () => {
    const board = buildBoard([file('final', 'S2', [place('S2-002', 'wrong'), place('S2-003', 'cannot_place')])]);
    const cells = cellsOf(board);
    expect(cells.rendered_wrong!.final).toMatchObject({ k: 1, n: 1, of: 'answered' });
    expect(cells.rendered_cannot!.final).toMatchObject({ k: 1, n: 2, of: 'cases' });
    expect(cells.stills_wrong!.final).toEqual({ kind: 'not_measured' });
    const noDistance = buildBoard([file('final', 'S3', [place('S3-002', 'wrong')])]);
    expect(cellsOf(noDistance).stills_distance!.final).toEqual({ kind: 'not_measured' });
  });

  it('structure cells', () => {
    const s1 = file('final', 'S1', [
      structure('S1-P1', 'P1', 61, [defect(1, 'caught'), defect(2, 'handed'), defect(3, 'passed_wrongly')]),
      structure('S1-P2', 'P2', 60, [defect(4, 'not_checked', 0.7, 'presence'), defect(5, 'not_assessed')], 'm-2'),
    ]);
    const board = buildBoard([s1]);
    const cells = cellsOf(board);
    expect(cells.structure_wrong!.final).toMatchObject({ kind: 'count', k: 1, n: 5, of: 'planted' });
    expect(cells.structure_others!.final).toEqual({ kind: 'others', notChecked: 1, caught: 1, handed: 1, notAssessed: 1, presenceClaims: 1 });
    expect(cells.structure_alarms!.final).toMatchObject({ kind: 'count', k: 2, n: 14, of: 'sound' });
    expect(cells.structure_time!.final).toEqual({
      kind: 'time',
      inside: 1,
      views: [
        { id: 'S1-P1', view: 'P1', seconds: 61, costInr: 4 },
        { id: 'S1-P2', view: 'P2', seconds: 60, costInr: 4 },
      ],
    });
    expect(cells.structure_wrong!['r2-start']).toEqual({ kind: 'not_planned' });
    expect(board.models).toEqual(['m-1', 'm-2']);
  });

  it('plates are two rows', () => {
    const printed = file('final', 'S3-plates', [plate('S3-010', 'printed', 'right'), plate('S3-011', 'printed', 'wrong'), plate('S3-012', 'printed', 'refused')]);
    const board = buildBoard([printed]);
    const cells = cellsOf(board);
    expect(cells.plates_printed!.final).toEqual({ kind: 'plates', right: 1, wrong: 1, refused: 1, noAnswer: 0, n: 3 });
    expect(cells.plates_household!.final).toEqual({ kind: 'not_measured' });
    const both = buildBoard([file('final', 'S3-plates', [plate('S3-010', 'printed', 'right'), plate('S3-013', 'household', 'no_answer')])]);
    expect(cellsOf(both).plates_household!.final).toEqual({ kind: 'plates', right: 0, wrong: 0, refused: 0, noAnswer: 1, n: 1 });
    expect(cellsOf(both).plates_printed!.final).toMatchObject({ n: 1, right: 1 });
    expect(board.models).toEqual(['m-p']);
  });

  it('lists broke, seen early and not run with their reason', () => {
    const f = file('final', 'S3', stills(), {
      planned: [...stills().map((c) => c.id), 'S3-014', 'S3-015'],
      excluded: [{ id: 'S3-015', reason: 'The close-up is missing.' }],
    });
    const board = buildBoard([f]);
    expect(board.listed).toEqual([
      { id: 'S3-011', build: 'final', set: 'S3', why: 'broke', detail: 'The server answered 500.' },
      { id: 'S3-015', build: 'final', set: 'S3', why: 'seen_early', detail: 'The close-up is missing.' },
      { id: 'S3-014', build: 'final', set: 'S3', why: 'not_run' },
    ]);
    const cannot = file('round1', 'S3', [], { canAsk: false, planned: ['S3-002'] });
    expect(buildBoard([cannot]).listed).toEqual([]);
  });

  it('takes the Round 1 record from the stored check', () => {
    const early = file('round1', 'S1', [structure('S1-P1', 'P1', 60, [defect(3, 'passed_wrongly', 0.95), defect(1, 'passed_wrongly', 0.95), defect(2, 'caught')], 'm-1', '2026-12-08T10:00:00.000Z')], {
      origin: 'stored_check',
      half: 'open',
      label: 'record-2026-12-08',
    });
    const later = file('round1', 'S1', [structure('S1-P2', 'P2', 60, [defect(1, 'caught')], 'm-1', '2026-12-09T10:00:00.000Z')], {
      origin: 'stored_check',
      half: 'open',
      label: 'record-2026-12-09',
    });
    const board = buildBoard([later, early]);
    expect(board.record).toEqual({ view: 'P1', at: '2026-12-08T10:00:00.000Z', passedWrongly: 2, planted: 3, confidences: [0.95, 0.95] });
    expect(cellsOf(board).structure_wrong!.round1).toEqual({ kind: 'not_measured' });
    expect(board.anySealedRun).toBe(false);
  });

  it('carries the seal as it was given', () => {
    const seal: SealFile = {
      rule: 'r',
      sealedAt: AT,
      manifestSha256: 'b'.repeat(64),
      sealed: { S1: 2, S2: 3, S3: 4 },
      open: { S1: 2, S2: 3, S3: 4 },
    };
    expect(buildBoard([], seal).seal).toBe(seal);
  });
});

describe('the date of a build', () => {
  it('with only an open-half file there is no date; with a sealed file it is that file\'s stamp', () => {
    const open = file('round1', 'S1', [], { half: 'open', build: { id: 'round1', commit: 'open-commit', committedAt: '2026-12-02T00:00:00.000Z', dirty: false } });
    const onlyOpen = buildBoard([open]).builds.find((b) => b.id === 'round1')!;
    expect(onlyOpen.committedAt).toBeUndefined();
    expect(onlyOpen.commit).toBeUndefined();
    const sealed = file('round1', 'S1', [], { build: { id: 'round1', commit: 'sealed-commit', committedAt: '2026-12-03T00:00:00.000Z', dirty: false } });
    const both = buildBoard([open, sealed]).builds.find((b) => b.id === 'round1')!;
    expect(both.committedAt).toBe('2026-12-03T00:00:00.000Z');
    expect(both.commit).toBe('sealed-commit');
  });
});

describe('the table over an empty results folder', () => {
  it('prints not measured yet in every cell and does not throw', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'board-'));
    try {
      await writeFile(join(dir, '.gitkeep'), '');
      const files = await loadAllResults(dir);
      expect(files).toEqual([]);
      const text = boardText(buildBoard(files), 'text');
      expect(text).toContain('not measured yet');
      for (const form of ['text', 'markdown'] as const) {
        const table = boardText(buildBoard(files), form);
        expect(table.split('\n').filter((l) => l.includes('not measured yet')).length).toBeGreaterThan(0);
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe('BOARD_WORDS', () => {
  const entries = Object.entries(BOARD_WORDS);
  const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!).sort();

  it('the words are whole', () => {
    expect(entries.length).toBeGreaterThan(0);
    for (const [key, pair] of entries) {
      expect(pair.en.trim(), key).not.toBe('');
      expect(pair.hi.trim(), key).not.toBe('');
      const latin = pair.en.replace(/\{\w+\}/g, '');
      if (/[A-Za-z]{4,}/.test(latin)) expect(/[ऀ-ॿ]/.test(pair.hi), `${key} has no Devanagari`).toBe(true);
      for (const side of [pair.en, pair.hi]) {
        expect(/[०-९]/.test(side), `${key} has a Devanagari digit`).toBe(false);
        expect(/[·→←↔⟶]/.test(side), `${key} has a middle dot or an arrow`).toBe(false);
        expect(/ [-–—] /.test(side), `${key} has a spaced dash`).toBe(false);
      }
      expect(vars(pair.hi), key).toEqual(vars(pair.en));
    }
  });

  it('every row names a pair', () => {
    for (const row of BOARD_ROWS) expect(BOARD_WORDS[row.words], row.id).toBeDefined();
  });
});
