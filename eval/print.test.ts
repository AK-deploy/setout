import { describe, expect, it } from 'vitest';
import type { CaseRow, PlacementRow, PlateRow, ResultFile, StructureRow } from './core/result.js';
import type { DefectRow } from './core/structure.js';
import { tallyLines } from './print.js';

const AT = '2026-12-10T09:00:00.000Z';

function fileOf(set: ResultFile['set'], cases: CaseRow[], over: Partial<ResultFile> = {}): ResultFile {
  return {
    format: 1,
    origin: 'runner',
    build: { id: 'r2-start', commit: '0123456789abcdef0123456789abcdef01234567', committedAt: AT, dirty: false },
    set,
    half: 'open',
    casesSha256: 'x',
    planned: cases.map((c) => c.id),
    excluded: [],
    canAsk: true,
    sessions: [],
    cases,
    ...over,
  };
}

function place(id: string, true_place: string, count: PlacementRow['count'], distanceMm?: number): PlacementRow {
  return {
    kind: 'place',
    id,
    at: AT,
    seconds: 2,
    true_place,
    status: count === 'cannot_place' ? 'cannot_place' : 'placed',
    ...(distanceMm === undefined ? {} : { distanceMm }),
    count,
  };
}

const broke = (id: string, true_place?: string): CaseRow => ({
  kind: 'broke',
  id,
  at: AT,
  seconds: 0.4,
  message: 'The server answered 500.',
  ...(true_place === undefined ? {} : { true_place }),
});

function defect(n: number, count: DefectRow['count']): DefectRow {
  return {
    defectId: `D0${n}`,
    elementId: `C${n}`,
    defect: 'missing',
    n,
    status: 'shifted',
    confidence: 0.8,
    secondLook: 'none',
    handoff: false,
    claim: 'everything',
    count,
  };
}

function structure(id: string, view: StructureRow['view'], seconds: number, planted: DefectRow[]): StructureRow {
  return {
    kind: 'structure',
    id,
    at: AT,
    seconds,
    view,
    runId: `run-${id}`,
    model: 'm-1',
    calls: 2,
    costInr: 4,
    serverMs: 1000,
    elements: 20,
    sound: 12,
    planted,
    falseAlarms: [{ n: 9, elementId: 'B1', status: 'different', confidence: 0.4 }],
    plantedNotInCheck: [],
    warnings: 0,
  };
}

function plate(id: string, plate_kind: PlateRow['plate_kind'], count: PlateRow['count'], seconds: number, costInr?: number): PlateRow {
  return {
    kind: 'plate',
    id,
    at: AT,
    seconds,
    plate_kind,
    true_record: 'R',
    shown: [],
    model: 'm-1',
    ...(costInr === undefined ? {} : { costInr }),
    count,
  };
}

const PLACEMENT_ROWS: CaseRow[] = [
  place('S3-001', 'P-1', 'right', 2),
  place('S3-002', 'P-2', 'right', 4),
  place('S3-003', 'none', 'right', 9),
  place('S3-004', 'P-3', 'wrong'),
  place('S3-005', 'line', 'cannot_place'),
  broke('S3-006', 'P-4'),
];

describe('tallyLines', () => {
  it('prints placement counts with their ranges, and again for the pads', () => {
    const lines = tallyLines(fileOf('S3', PLACEMENT_ROWS));
    expect(lines[0]).toBe('r2-start 0123456, S3, open, 6 of 6 cases run');
    expect(lines).toContain('Right place 3, wrong pad stated 1, Cannot place 1, broke 1');
    expect(lines.some((l) => l.startsWith('Wrong pad stated: 1 of 4 answered ('))).toBe(true);
    expect(lines.some((l) => l.startsWith('Cannot place: 1 of 6 cases ('))).toBe(true);
    const at = lines.indexOf('Cases whose true place is a pad:');
    expect(at).toBeGreaterThan(0);
    const after = lines.slice(at + 1);
    expect(after[0]).toMatch(/^Right pad: 2 of 3 answered \(/);
    expect(after[1]).toMatch(/^Wrong pad stated: 1 of 3 answered \(/);
    expect(after[2]).toMatch(/^Cannot place: 0 of 4 cases \(at most about /);
  });

  it('prints distance for the table stills only', () => {
    const s3 = tallyLines(fileOf('S3', PLACEMENT_ROWS));
    expect(s3).toContain('Distance from the true spot: median 4 mm, 95th percentile 9 mm, 3 answered');
    const s2 = tallyLines(fileOf('S2', PLACEMENT_ROWS));
    expect(s2.some((l) => l.startsWith('Distance from the true spot'))).toBe(false);
    const none = tallyLines(fileOf('S3', [place('S3-001', 'P-1', 'wrong')]));
    expect(none).toContain('Distance from the true spot: no answered case carries a spot');
  });

  it('prints a zero with its bound', () => {
    const rows = [place('S2-001', 'P-1', 'right'), place('S2-002', 'P-2', 'right'), place('S2-003', 'P-3', 'right'), place('S2-004', 'P-4', 'right')];
    expect(tallyLines(fileOf('S2', rows))).toContain('Wrong pad stated: 0 of 4 answered (at most about 53%)');
  });

  it('prints the five structure counts and the time', () => {
    const planted = [
      defect(1, 'caught'),
      defect(2, 'caught'),
      defect(3, 'handed'),
      defect(4, 'passed_wrongly'),
      defect(5, 'passed_wrongly'),
      defect(6, 'passed_wrongly'),
      defect(7, 'not_checked'),
      defect(8, 'not_assessed'),
    ];
    const lines = tallyLines(fileOf('S1', [structure('S1-P1', 'P1', 96, planted)]));
    expect(lines).toContain('Planted defects: 8 in 1 views');
    expect(lines).toContain('Passed wrongly: 3 of 8 planted defects (14% to 69%)');
    expect(lines).toContain('Caught 2, handed to a person 1, not checked 1, not assessed 1');
    expect(lines.some((l) => l.startsWith('False alarms: 1 of 12 elements with no planted defect ('))).toBe(true);
    expect(lines).toContain('Inside 60 s: 0 of 1 views');
    expect(lines).toContain('S1-P1: 96.0 s, ₹4.00, 2 model calls, m-1');
    expect(lines).toContain('Model: m-1');
  });

  it('never adds printed and household plates', () => {
    const rows: CaseRow[] = [
      plate('S3-010', 'printed', 'right', 10, 1),
      plate('S3-011', 'printed', 'wrong', 20, 3),
      plate('S3-012', 'printed', 'refused', 30),
      plate('S3-013', 'household', 'right', 5, 1),
    ];
    const lines = tallyLines(fileOf('S3-plates', rows));
    const printed = lines.filter((l) => l.startsWith('Printed plates:'));
    const household = lines.filter((l) => l.startsWith('Household plates:'));
    expect(printed).toEqual(['Printed plates: right 1, wrong 1, refused 1, no answer 0, of 3; median 20.0 s, median ₹2.00 a plate']);
    expect(household).toEqual(['Household plates: right 1, wrong 0, refused 0, no answer 0, of 1; median 5.0 s, median ₹1.00 a plate']);
    expect(lines.filter((l) => l.includes('plates:')).some((l) => /of 4\b/.test(l))).toBe(false);
  });

  it('says could not be asked and nothing else', () => {
    const lines = tallyLines(fileOf('S2', [], { canAsk: false, cannotAskWhy: 'This build has no place endpoint.', planned: ['S2-001'] }));
    expect(lines).toEqual(['r2-start 0123456, S2, open, 0 of 1 cases run', 'Could not be asked: This build has no place endpoint.']);
  });

  it('lists broke, seen early and not run', () => {
    const plain = tallyLines(fileOf('S3', [place('S3-001', 'P-1', 'right')]));
    expect(plain.some((l) => /^(Broke|Seen early|Not run)/.test(l))).toBe(false);

    const rows = [place('S3-001', 'P-1', 'right'), broke('S3-002', 'P-2')];
    const lines = tallyLines(
      fileOf('S3', rows, {
        planned: ['S3-001', 'S3-002', 'S3-003', 'S3-006', 'S3-007'],
        excluded: [{ id: 'S3-003', reason: 'shown to the coder' }],
      }),
    );
    expect(lines).toContain('Broke: S3-002 (The server answered 500.)');
    expect(lines).toContain('Seen early, not counted: S3-003 (shown to the coder)');
    expect(lines).toContain('Not run: S3-006, S3-007');
  });
});
