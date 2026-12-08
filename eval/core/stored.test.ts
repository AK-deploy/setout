import { describe, expect, it } from 'vitest';
import type { CheckRun } from '../../shared/api.js';
import type { Finding, FindingStatus } from '../../shared/findings.js';
import { ResultFileSchema, isBoardFile, type BuildStamp } from './result.js';
import { resultFromStoredCheck } from './stored.js';

const STAMP: BuildStamp = { id: 'round1', commit: 'a'.repeat(40), committedAt: '2026-12-01T10:00:00+05:30', dirty: false };

function finding(n: number, elementId: string, status: FindingStatus, confidence: number): Finding {
  return {
    n,
    elementId,
    kind: 'column',
    label: elementId,
    status,
    confidence,
    note: '',
    severity: 'none',
    why: '',
    reference: '',
    secondLook: 'none',
  };
}

function storedRun(extra: Partial<CheckRun> = {}): CheckRun {
  return {
    id: 'run-1',
    createdAt: '2026-12-08T09:30:00.000Z',
    projectId: 'shanti-a',
    projectName: 'Shanti A',
    anchorId: 'P1',
    source: 'upload',
    mode: 'live',
    model: 'test-model',
    appVersion: '0.0.0',
    durationMs: 96000,
    usage: { calls: 6, inputTokens: 1000, outputTokens: 100 },
    costUsd: 0.5,
    costInr: 42.5,
    width: 100,
    height: 100,
    marks: [],
    findings: [
      finding(1, 'COL-S2-B3', 'missing', 0.9),
      finding(2, 'COL-S0-C2', 'as_designed', 0.95),
      finding(3, 'BM-S1-C2-C3', 'as_designed', 0.95),
      finding(4, 'COL-S0-A1', 'as_designed', 0.9),
      finding(5, 'COL-S0-B1', 'as_designed', 0.9),
    ],
    warnings: ['one repair'],
    hashes: { photo: '', design: '' },
    images: { photo: '', design: '' },
    ...extra,
  } as CheckRun;
}

describe('a stored check filed as a result', () => {
  it('scores a stored check like a live one', () => {
    const file = resultFromStoredCheck(storedRun(), STAMP);
    expect(file.cases).toHaveLength(1);
    const row = file.cases[0]!;
    if (row.kind !== 'structure') throw new Error('not a structure row');
    expect(row.id).toBe('S1-P1');
    expect(row.view).toBe('P1');
    expect(row.planted).toHaveLength(3);
    expect(row.planted.filter((d) => d.count === 'passed_wrongly')).toHaveLength(2);
    expect(row.planted.filter((d) => d.count === 'caught')).toHaveLength(1);
    expect(row.sound).toBe(2);
    expect(row.seconds).toBe(96);
    expect(row.serverMs).toBe(96000);
    expect(row.model).toBe('test-model');
    expect(row.calls).toBe(6);
    expect(row.costInr).toBe(42.5);
    expect(row.runId).toBe('run-1');
    expect(row.warnings).toBe(1);
  });

  it('is marked as a record and stays out of the table', () => {
    const file = resultFromStoredCheck(storedRun(), STAMP);
    expect(file.origin).toBe('stored_check');
    expect(file.label).toBe('record-2026-12-08');
    expect(isBoardFile(file)).toBe(false);
    expect(ResultFileSchema.safeParse(file).success).toBe(true);
  });

  it('will not file what is not a measured run of an open view', () => {
    expect(() => resultFromStoredCheck(storedRun({ mode: 'standin' }), STAMP)).toThrow(
      'This check was answered with no model. It is not a measured run.',
    );
    expect(() => resultFromStoredCheck(storedRun({ projectId: 'plant-sample' }), STAMP)).toThrow('This check is of another project.');
    expect(() => resultFromStoredCheck(storedRun({ anchorId: 'D1' }), STAMP)).toThrow('This check is not of one of the four views.');
    expect(() => resultFromStoredCheck(storedRun({ anchorId: 'P2' }), STAMP)).toThrow(
      'S1-P2 is sealed. A stored check of a sealed view is not filed.',
    );
  });
});
