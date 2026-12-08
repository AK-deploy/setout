import { describe, expect, it } from 'vitest';
import { gateLine } from './gate.js';
import type { CaseRow, PlacementRow, ResultFile } from './core/result.js';

const AT = '2026-12-11T20:00:00.000Z';

function place(id: string, true_place: string, count: PlacementRow['count']): PlacementRow {
  return {
    kind: 'place',
    id,
    at: AT,
    seconds: 1,
    true_place,
    status: count === 'cannot_place' ? 'cannot_place' : 'placed',
    count,
  };
}

function file(cases: CaseRow[]): ResultFile {
  return {
    format: 1,
    origin: 'runner',
    build: { id: 'r2-start', commit: 'a'.repeat(40), committedAt: AT, dirty: false },
    set: 'S3',
    half: 'open',
    casesSha256: 'b'.repeat(64),
    planned: cases.map((c) => c.id),
    excluded: [],
    canAsk: true,
    sessions: [],
    cases,
  };
}

function rows(right: number, wrong: number, cannot: number): CaseRow[] {
  const out: CaseRow[] = [];
  let n = 0;
  const next = () => `S3-${String(++n).padStart(3, '0')}`;
  for (let i = 0; i < right; i++) out.push(place(next(), 'P-1', 'right'));
  for (let i = 0; i < wrong; i++) out.push(place(next(), 'P-1', 'wrong'));
  for (let i = 0; i < cannot; i++) out.push(place(next(), 'P-1', 'cannot_place'));
  return out;
}

describe('the Friday gate', () => {
  it('works the gate out', () => {
    const met = gateLine(file(rows(18, 2, 0)), '2026-12-11');
    expect(met.met).toBe(true);
    expect(met.ask).toBeUndefined();

    const missed = gateLine(file(rows(17, 3, 0)), '2026-12-11');
    expect(missed.met).toBe(false);
    expect(missed.ask).toContain('17 of 20 answered');
    expect(missed.ask).toBe(
      'The open stills gave the right pad in 17 of 20 answered. That is below the gate. Do we continue with place by position, or run the scoreboard-only plan on the same photographs?',
    );

    const none = gateLine(file(rows(0, 0, 6)), '2026-12-11');
    expect(none.met).toBe(false);
    expect(none.ask).toContain('0 of 0 answered');
  });

  it('counts only the cases whose true place is a pad', () => {
    const cases = [...rows(9, 1, 0), place('S3-040', 'none', 'wrong'), place('S3-041', 'line', 'cannot_place')];
    const gate = gateLine(file(cases), '2026-12-11');
    expect(gate.met).toBe(true);
    expect(gate.line).toContain('right pad 9 of 10 answered; Cannot place 0 of 10 cases.');
  });

  it('writes the line the coder finishes', () => {
    const { line } = gateLine(file(rows(18, 1, 1)), '2026-12-11');
    expect(line).toContain('r2-start');
    expect(line).toContain('the open table stills');
    expect(line).toContain('right pad 18 of 19 answered');
    expect(line).toContain('Cannot place 1 of 20 cases');
    expect(line.startsWith('2026-12-11: ')).toBe(true);
    expect(line.endsWith('Decision: ')).toBe(true);
  });
});
