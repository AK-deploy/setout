import { describe, expect, it } from 'vitest';
import { BUILD_IDS } from './builds.js';
import { ResultFileSchema, isBoardFile, resultFileName, type CaseRow, type ResultFile } from './result.js';
import type { ResultSet } from './builds.js';

const AT = '2026-12-10T09:00:00.000Z';

function file(set: ResultSet, cases: CaseRow[], over: Partial<ResultFile> = {}): ResultFile {
  return {
    format: 1,
    origin: 'runner',
    build: { id: 'final', commit: 'abc1234', committedAt: AT, dirty: false },
    set,
    half: 'sealed',
    casesSha256: 'f'.repeat(64),
    planned: cases.map((c) => c.id),
    excluded: [],
    canAsk: true,
    sessions: [
      {
        startedAt: AT,
        endedAt: AT,
        url: 'http://localhost:8912',
        runnerCommit: 'abc1234',
        health: { version: '1.0.0', mode: 'live', model: 'claude-opus-5-5', provider: 'claude' },
        stopped: { why: 'done', message: 'All planned cases asked.' },
      },
    ],
    cases,
    ...over,
  };
}

const structureRow: CaseRow = {
  kind: 'structure',
  id: 'S1-P1',
  at: AT,
  seconds: 31.4,
  view: 'P1',
  runId: 'run-1',
  model: 'claude-opus-5-5',
  calls: 2,
  costInr: 4.2,
  serverMs: 30000,
  elements: 20,
  sound: 17,
  planted: [
    {
      defectId: 'D02',
      elementId: 'C2',
      defect: 'shifted',
      n: 3,
      status: 'shifted',
      confidence: 0.8,
      secondLook: 'agreed',
      handoff: false,
      claim: 'everything',
      count: 'caught',
    },
  ],
  falseAlarms: [{ n: 9, elementId: 'B1', status: 'different', confidence: 0.4 }],
  plantedNotInCheck: ['D05'],
  warnings: 0,
};

const placeRow: CaseRow = {
  kind: 'place',
  id: 'S2-001',
  at: AT,
  seconds: 2.1,
  true_place: 'P-3',
  status: 'placed',
  stated: 'P-3',
  spotOnSheetMm: [120.5, 80],
  distanceMm: 4.5,
  marginM: 0.12,
  count: 'right',
};

const plateRow: CaseRow = {
  kind: 'plate',
  id: 'S3-002',
  at: AT,
  seconds: 12,
  plate_kind: 'printed',
  true_record: 'PO 1045 line 3, CH-02',
  status: 'read',
  matched: 'PO 1045 line 3, CH-02',
  shown: ['WC-350-A', 'K24-07731'],
  model: 'claude-opus-5-5',
  calls: 1,
  costInr: 1.1,
  count: 'right',
};

const brokeRow: CaseRow = {
  kind: 'broke',
  id: 'S3-003',
  at: AT,
  seconds: 0.4,
  httpStatus: 500,
  error: 'internal',
  message: 'The server answered 500.',
};

describe('result file', () => {
  it('names a result file by build, set and half', () => {
    expect(resultFileName('final', 'S3-plates', 'sealed')).toBe('final.S3-plates.sealed.json');
    expect(resultFileName('final', 'S3-plates', 'sealed', 'claude')).toBe('final.S3-plates.sealed.claude.json');
    expect(resultFileName('final', 'S1', 'open', 'claude')).toBe('final.S1.open.claude.json');
  });

  it('only a sealed, unlabelled runner file of a tagged build fills the table', () => {
    const base = file('S2', [placeRow]);
    expect(isBoardFile(base)).toBe(true);
    expect(isBoardFile({ ...base, half: 'open' })).toBe(false);
    expect(isBoardFile({ ...base, label: 'claude' })).toBe(false);
    expect(isBoardFile({ ...base, build: { ...base.build, id: 'working' } })).toBe(false);
    expect(isBoardFile({ ...base, origin: 'stored_check' })).toBe(false);
  });

  it('a file reads back as it was written', () => {
    const files = [
      file('S1', [structureRow], { half: 'open' }),
      file('S2', [placeRow, brokeRow]),
      file('S3', [plateRow], { label: 'claude' }),
      file('S3-plates', [plateRow], { canAsk: false, cannotAskWhy: 'The build has no plate question.' }),
    ];
    for (const f of files) {
      expect(ResultFileSchema.parse(JSON.parse(JSON.stringify(f)))).toEqual(f);
    }
  });

  it('rejects an unknown field, a wrong count word and a bad label', () => {
    const f = file('S2', [placeRow]);
    expect(ResultFileSchema.safeParse({ ...f, total: 12 }).success).toBe(false);
    expect(ResultFileSchema.safeParse({ ...f, cases: [{ ...placeRow, rate: 0.5 }] }).success).toBe(false);
    expect(ResultFileSchema.safeParse({ ...f, cases: [{ ...placeRow, count: 'correct' }] }).success).toBe(false);
    expect(ResultFileSchema.safeParse({ ...f, label: 'Not Allowed' }).success).toBe(false);
  });

  it('the three builds are the three tags, in column order', () => {
    expect([...BUILD_IDS]).toEqual(['round1', 'r2-start', 'final']);
  });
});
