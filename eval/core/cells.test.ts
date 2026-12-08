import { describe, expect, it } from 'vitest';
import { boardText } from '../board-text.js';
import { buildBoard, type Cell, type Listed } from './board.js';
import { cellLines, listedText } from './cells.js';
import { countRange } from './stats.js';

const format = { rupees: (value: number) => `₹${value.toFixed(2)}` };

const count = (k: number, n: number, of: 'answered' | 'cases' | 'planted' | 'sound'): Cell => ({ kind: 'count', k, n, of, range: countRange(k, n) });

const others = (presenceClaims: number): Cell => ({ kind: 'others', notChecked: 2, caught: 3, handed: 1, notAssessed: 0, presenceClaims });

describe('cells', () => {
  it('writes a cell in both languages', () => {
    const cell = count(1, 4, 'answered');
    expect(cellLines(cell, 'en', format)).toEqual(['1 of 4 answered (5% to 70%)']);
    const hi = cellLines(cell, 'hi', format);
    expect(hi).toHaveLength(1);
    expect(hi[0]).toMatch(/[ऀ-ॿ]/);
    expect(hi[0]).toContain('1');
    expect(hi[0]).toContain('4');
    expect(hi[0]).toContain('5% से 70%');
    expect(cellLines(others(0), 'en', format)).toEqual(['3 caught, 1 handed to a person, 0 not assessed']);
    expect(cellLines(others(5), 'en', format)).toEqual(['2 not checked, 3 caught, 1 handed to a person, 0 not assessed']);
  });

  it('writes every kind of measured cell', () => {
    expect(cellLines(count(1, 6, 'cases'), 'en', format)).toEqual(['1 of 6 cases (3% to 56%)']);
    expect(cellLines(count(3, 8, 'planted'), 'en', format)).toEqual(['3 of 8 planted defects (14% to 69%)']);
    expect(cellLines(count(0, 30, 'sound'), 'en', format)).toEqual(['0 of 30 elements with no planted defect (at most about 10%)']);
    expect(cellLines(count(0, 0, 'answered'), 'en', format)).toEqual(['0 of 0 answered (no cases)']);
    expect(cellLines({ kind: 'distance', n: 3, medianMm: 4, p95Mm: 9.25 }, 'en', format)).toEqual([
      'Median 4.0 mm, 95th percentile 9.3 mm, 3 answered',
    ]);
    const time: Cell = {
      kind: 'time',
      inside: 1,
      views: [
        { id: 'S1-P1', view: 'P1', seconds: 96.4, costInr: 3.97 },
        { id: 'S1-P2', view: 'P2', seconds: 41, costInr: 2 },
      ],
    };
    expect(cellLines(time, 'en', format)).toEqual(['1 of 2 views inside 60 s', 'S1-P1: 96 s, ₹3.97', 'S1-P2: 41 s, ₹2.00']);
    expect(cellLines({ kind: 'plates', right: 5, wrong: 1, refused: 2, noAnswer: 0, n: 8 }, 'en', format)).toEqual([
      'Right 5, wrong 1, refused 2, no answer 0, of 8',
    ]);
    for (const kind of ['not_measured', 'could_not_be_asked', 'not_planned'] as const) expect(cellLines({ kind }, 'en', format)).toEqual([]);
  });

  it('writes the list', () => {
    const three: Listed[] = [
      { id: 'S3-019', build: 'final', set: 'S3', why: 'broke' },
      { id: 'S3-022', build: 'final', set: 'S3', why: 'seen_early' },
      { id: 'S3-031', build: 'final', set: 'S3', why: 'not_run' },
    ];
    expect(listedText(three, 'en')).toBe('S3-019 (final, broke), S3-022 (final, seen early), S3-031 (final, not run)');
    const many: Listed[] = Array.from({ length: 14 }, (_, i) => ({ id: `S2-${String(100 + i).padStart(3, '0')}`, build: 'final', set: 'S2', why: 'not_run' }));
    const run = listedText(many, 'en');
    expect(run).toBe('S2-100 to S2-113, 14 cases (final, not run)');
    expect(listedText([...many.slice(0, 12), { ...many[12]!, build: 'r2-start' }], 'en').split(', ')).toHaveLength(26);
    expect(listedText([], 'en')).toBe('none');
    expect(listedText([], 'hi')).toBe('कोई नहीं');
  });

  it('prints the board as Markdown', () => {
    const text = boardText(buildBoard([]), 'markdown');
    const lines = text.split('\n');
    const head = lines.find((l) => l.startsWith('| Measure'))!;
    expect(head).toContain('`round1`');
    expect(head).toContain('`r2-start`');
    expect(head).toContain('`final`');
    const rows = lines.filter((l) => l.startsWith('| ') && !l.startsWith('| Measure'));
    expect(rows).toHaveLength(11);
    expect(rows[0]).toBe('| Table stills, wrong pad stated | not measured yet | not measured yet | not measured yet |');
    expect(rows[5]).toBe('| Structure, planted defects passed wrongly | not measured yet | Not run | not measured yet |');
    expect(rows[1]).toContain('Cannot place');
    expect(text).not.toMatch(/[\[\]{}]/);
    expect(text).toContain('The structure pictures were public before the seal.');
    expect(text).toContain('A small set bounds the true rate only loosely.');
    expect(boardText(buildBoard([]), 'text')).not.toMatch(/[\[\]{}]/);
  });
});
