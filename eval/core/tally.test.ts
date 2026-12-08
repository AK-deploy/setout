import { describe, expect, it } from 'vitest';
import type { DefectRow } from './structure.js';
import type { CaseRow, PlacementRow, PlateRow, ResultFile, StructureRow } from './result.js';
import { modelsOf, notRun, tallyPlacement, tallyPlates, tallyStructure } from './tally.js';

const AT = '2026-12-10T09:00:00.000Z';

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

function defect(n: number, count: DefectRow['count'], claim: DefectRow['claim'] = 'everything'): DefectRow {
  return {
    defectId: `D0${n}`,
    elementId: `C${n}`,
    defect: 'shifted',
    n,
    status: 'shifted',
    confidence: 0.8,
    secondLook: 'none',
    handoff: false,
    claim,
    count,
  };
}

function structure(id: string, view: StructureRow['view'], seconds: number, planted: DefectRow[], model = 'm-1'): StructureRow {
  return {
    kind: 'structure',
    id,
    at: AT,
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

const broke = (id: string, true_place?: string): CaseRow => ({
  kind: 'broke',
  id,
  at: AT,
  seconds: 0.4,
  message: 'The server answered 500.',
  ...(true_place === undefined ? {} : { true_place }),
});

describe('tally', () => {
  it('adds placement rows up', () => {
    const rows: CaseRow[] = [
      place('S3-001', 'P-1', 'right', 2),
      place('S3-002', 'P-2', 'right', 4),
      place('S3-003', 'none', 'right', 9),
      place('S3-004', 'P-3', 'wrong'),
      place('S3-005', 'line', 'cannot_place'),
      broke('S3-006', 'P-4'),
    ];
    const t = tallyPlacement(rows);
    expect(t).toMatchObject({ cases: 6, right: 3, wrong: 1, cannotPlace: 1, broke: 1, answered: 4 });
    expect(t.distances).toEqual([2, 4, 9]);
    expect(t.medianMm).toBe(4);
    expect(t.p95Mm).toBe(9);

    const pads = tallyPlacement(rows, 'pads');
    expect(pads).toMatchObject({ cases: 4, right: 2, wrong: 1, cannotPlace: 0, broke: 1, answered: 3 });
    expect(pads.distances).toEqual([2, 4]);
  });

  it('gives no median for no distances', () => {
    const t = tallyPlacement([place('S2-001', 'P-1', 'wrong')]);
    expect(t.medianMm).toBeUndefined();
    expect(t.p95Mm).toBeUndefined();
  });

  it('adds structure rows up', () => {
    const rows: CaseRow[] = [
      structure('S1-P1', 'P1', 61.0, [defect(1, 'caught'), defect(2, 'handed'), defect(3, 'passed_wrongly', 'presence')]),
      structure('S1-P2', 'P2', 60.0, [defect(4, 'not_checked', 'presence'), defect(5, 'not_assessed')]),
      broke('S1-P3'),
    ];
    const t = tallyStructure(rows);
    expect(t).toMatchObject({
      views: 2,
      broke: 1,
      planted: 5,
      caught: 1,
      handed: 1,
      passedWrongly: 1,
      notChecked: 1,
      notAssessed: 1,
      presenceClaims: 2,
      sound: 14,
      falseAlarms: 2,
      inside: 1,
    });
    expect(t.caught + t.handed + t.passedWrongly + t.notChecked + t.notAssessed).toBe(t.planted);
    expect(t.times).toEqual([
      { id: 'S1-P1', view: 'P1', seconds: 61, costInr: 4, inside: false },
      { id: 'S1-P2', view: 'P2', seconds: 60, costInr: 4, inside: true },
    ]);
  });

  it('keeps printed and household plates apart', () => {
    const rows: CaseRow[] = [
      plate('S3-010', 'printed', 'right', 10, 1),
      plate('S3-011', 'printed', 'wrong', 20, 3),
      plate('S3-012', 'printed', 'refused', 30),
      plate('S3-013', 'household', 'no_answer', 5, 2),
      plate('S3-014', 'household', 'right', 7, 4),
      broke('S3-015'),
    ];
    expect(tallyPlates(rows, 'printed')).toEqual({
      cases: 3,
      right: 1,
      wrong: 1,
      refused: 1,
      noAnswer: 0,
      medianSeconds: 20,
      medianInr: 2,
    });
    expect(tallyPlates(rows, 'household')).toEqual({
      cases: 2,
      right: 1,
      wrong: 0,
      refused: 0,
      noAnswer: 1,
      medianSeconds: 6,
      medianInr: 3,
    });
  });

  it('lists the models in order of first use', () => {
    const file = {
      cases: [
        structure('S1-P1', 'P1', 10, [], 'm-2'),
        plate('S3-010', 'printed', 'right', 10, 1),
        structure('S1-P2', 'P2', 10, [], 'm-2'),
        place('S2-001', 'P-1', 'right'),
      ],
    } as unknown as ResultFile;
    expect(modelsOf(file)).toEqual(['m-2', 'm-1']);
  });

  it('lists what has not run', () => {
    const file = {
      planned: ['S3-002', 'S3-003', 'S3-006'],
      excluded: [{ id: 'S3-006', reason: 'The close-up is missing.' }],
      cases: [plate('S3-002', 'printed', 'right', 10)],
    } as unknown as ResultFile;
    expect(notRun(file)).toEqual(['S3-003']);
  });
});
