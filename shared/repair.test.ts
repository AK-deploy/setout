import { describe, expect, it } from 'vitest';
import type { Mark } from './api.js';
import { demoProject } from './demo.js';
import { confidenceBand, confidenceText, reviewOrder } from './findings.js';
import { readFileSync } from 'node:fs';
import { FINDING_BASIS, LOOK_STATUSES, type MarkedElement, REPAIRED, looksOf, passedOn, repairCheck } from './repair.js';
import { assess } from './severity.js';
import { STRUCTURE_KINDS } from './types.js';

const RLO = String.fromCodePoint(0x202e);
const project = demoProject();
const el = (id: string) => {
  const e = project.elements.find((x) => x.id === id);
  if (!e) throw new Error(id);
  return e;
};
const mark = (n: number, elementId: string): Mark => ({ n, elementId, box: [0.1, 0.2, 0.3, 0.6], area: 0.08, hull: [[0.1, 0.2], [0.3, 0.2], [0.3, 0.6], [0.1, 0.6]] });
const marked: MarkedElement[] = [
  { mark: mark(1, 'COL-S0-C2'), element: el('COL-S0-C2') },
  { mark: mark(2, 'GRD-S1-C1-C2'), element: el('GRD-S1-C1-C2') },
  { mark: mark(3, 'WAL-S0-A2-A3'), element: el('WAL-S0-A2-A3') },
];

describe('repairCheck', () => {
  it('keeps a well-formed answer and sets severity from the element kind', () => {
    const { findings, warnings } = repairCheck(
      {
        findings: [
          { mark: 1, status: 'missing', confidence: 0.82, note: 'No column inside the outline.' },
          { mark: 2, status: 'missing', confidence: 0.9, note: 'No rail on this edge.' },
          { mark: 3, status: 'as_designed', confidence: 0.95, note: '' },
        ],
      },
      marked,
    );
    expect(warnings).toEqual([]);
    expect(findings.map((f) => f.status)).toEqual(['missing', 'missing', 'as_designed']);
    expect(findings[0]).toMatchObject({ severity: 'high', box: [0.1, 0.2, 0.3, 0.6] });
    expect(findings[0]).not.toHaveProperty('offsetCm');
    expect(findings[1]?.severity).toBe('high');
    expect(findings[1]?.reference).toMatch(/IS 4912/);
    expect(findings[2]?.severity).toBe('none');
  });

  it('hands every finding that is not a clean pass to a person, with what to do', () => {
    const { findings } = repairCheck(
      { findings: [{ mark: 1, status: 'missing', confidence: 0.9 }, { mark: 2, status: 'cannot_judge', confidence: 0.3 }, { mark: 3, status: 'as_designed', confidence: 0.95 }] },
      marked,
    );
    expect(findings[0]?.handoff?.ask).toMatch(/Confirm Column C2 · ground floor on site today/);
    expect(findings[1]?.handoff?.reason).toMatch(/does not show this element clearly/);
    expect(findings[2]?.handoff).toBeUndefined();
    const blank = repairCheck({ findings: [] }, marked).findings[0];
    expect(blank?.handoff?.reason).toMatch(/no answer/);
  });

  it('ignores any severity the model tries to set', () => {
    const { findings } = repairCheck({ findings: [{ mark: 3, status: 'missing', confidence: 0.9, severity: 'critical', why: 'x' }] }, marked);
    expect(findings[2]?.severity).toBe('medium');
    expect(findings[2]?.why).not.toBe('x');
  });

  it('marks unanswered elements “not assessed”', () => {
    const { findings, warnings } = repairCheck({ findings: [{ mark: 1, status: 'as_designed', confidence: 0.9 }] }, marked);
    expect(findings.map((f) => f.status)).toEqual(['as_designed', 'not_assessed', 'not_assessed']);
    expect(warnings.join(' ')).toMatch(/2 marked elements were not answered/);
  });

  it('drops answers for marks that were never asked about, and duplicates', () => {
    const { findings, warnings } = repairCheck(
      {
        findings: [
          { mark: 9, status: 'missing', confidence: 1 },
          { mark: 1, status: 'missing', confidence: 0.9 },
          { mark: 1, status: 'as_designed', confidence: 0.9 },
          { mark: 1.5, status: 'missing', confidence: 0.9 },
          'nonsense',
        ],
      },
      marked,
    );
    expect(findings[0]?.status).toBe('missing');
    expect(warnings).toHaveLength(5);
  });

  it('turns low confidence and unknown statuses into “Cannot judge”', () => {
    const { findings, warnings } = repairCheck(
      {
        findings: [
          { mark: 1, status: 'missing', confidence: 0.3 },
          { mark: 2, status: 'demolish_everything', confidence: 0.99 },
          { mark: 3, status: 'as_designed', confidence: 'high' },
        ],
      },
      marked,
    );
    expect(findings.map((f) => f.status)).toEqual(['cannot_judge', 'cannot_judge', 'cannot_judge']);
    expect(findings[0]?.severity).toBe('medium');
    expect(findings[2]?.severity).toBe('low');
    expect(warnings).toContain('Mark 2: unknown status, shown as “Cannot judge”.');
    expect(warnings.some((w) => w.startsWith('Mark 1: confidence 0.30 is below') && w.endsWith('shown as “Cannot judge”.'))).toBe(true);
  });

  it('clamps confidence and takes no position or size answer', () => {
    const { findings, warnings } = repairCheck(
      {
        findings: [
          { mark: 1, status: 'shifted', confidence: 7, box: [-50, 100, 2000, 400], offset_cm: 40, direction: 'right' },
          { mark: 2, status: 'missing', confidence: 0.8 },
          { mark: 3, status: 'different', confidence: 0.8, offset_cm: 55, direction: 'left' },
        ],
      },
      marked,
    );
    expect(findings[0]?.status).toBe('cannot_judge');
    expect(findings[2]?.status).toBe('cannot_judge');
    expect(findings[0]?.box).toEqual([0.1, 0.2, 0.3, 0.6]);
    expect(findings[1]?.box).toEqual([0.1, 0.2, 0.3, 0.6]);
    expect(findings[0]?.confidence).toBe(1);
    for (const f of findings) {
      expect(f).not.toHaveProperty('offsetCm');
      expect(f).not.toHaveProperty('direction');
    }
    expect(warnings).toContain('Mark 1: the model gave a position or size answer, which this check does not take; shown as “Cannot judge”.');
    expect(warnings).toContain('Mark 3: the model gave a position or size answer, which this check does not take; shown as “Cannot judge”.');
  });

  it('takes no position or size answer: shifted with an offset and a direction, and different', () => {
    const { findings, warnings } = repairCheck(
      { findings: [{ mark: 1, status: 'shifted', confidence: 0.9, offset_cm: 40, direction: 'right' }, { mark: 2, status: 'different', confidence: 0.9 }, { mark: 3, status: 'as_designed', confidence: 0.9 }] },
      marked,
    );
    expect(findings.map((f) => f.status)).toEqual(['cannot_judge', 'cannot_judge', 'as_designed']);
    expect(findings[0]).not.toHaveProperty('offsetCm');
    expect(findings[0]).not.toHaveProperty('direction');
    expect(warnings.filter((w) => w.includes('a position or size answer'))).toHaveLength(2);
  });

  it('accepts exactly three answers', () => {
    expect([...LOOK_STATUSES]).toEqual(['as_designed', 'missing', 'cannot_judge']);
    for (const status of LOOK_STATUSES) {
      const { findings, warnings } = repairCheck({ findings: [{ mark: 1, status, confidence: 0.9 }] }, marked);
      expect(findings[0]?.status).toBe(status);
      expect(findings[0]?.confidence).toBe(0.9);
      expect(warnings.filter((w) => w.startsWith('Mark 1'))).toEqual([]);
    }
  });

  it('strips control characters from notes and cuts them short', () => {
    const { findings } = repairCheck({ findings: [{ mark: 1, status: 'missing', confidence: 0.9, note: `line one\n${RLO}line two ${'x'.repeat(400)}` }] }, marked);
    const note = findings[0]?.note ?? '';
    expect(note.length).toBeLessThanOrEqual(240);
    expect(note).not.toContain('\n');
    expect(note).not.toContain(RLO);
  });

  it('never throws, whatever it is given', () => {
    for (const raw of [null, undefined, 42, 'text', [], {}, { findings: null }, { findings: [null, [], { mark: {} }] }, [{ mark: 1 }]]) {
      const { findings } = repairCheck(raw, marked);
      expect(findings).toHaveLength(3);
      for (const f of findings) expect(['not_assessed', 'cannot_judge']).toContain(f.status);
    }
  });

  it('accepts a bare array as well as an object', () => {
    const { findings } = repairCheck([{ mark: 2, status: 'missing', confidence: 0.75 }], marked);
    expect(findings[1]?.status).toBe('missing');
  });
});

describe('severity rules', () => {
  it('rates structure and fall protection high, masonry medium', () => {
    expect(assess('column', 'missing').severity).toBe('high');
    expect(assess('guardrail', 'missing').severity).toBe('high');
    expect(assess('props', 'different').severity).toBe('high');
    expect(assess('wall', 'missing').severity).toBe('medium');
    expect(assess('chajja', 'missing').severity).toBe('medium');
  });

  it('gives every kind a reason and a reference for every deviation', () => {
    for (const kind of STRUCTURE_KINDS) {
      for (const status of ['missing', 'shifted', 'different'] as const) {
        const a = assess(kind, status);
        expect(a.why.length, `${kind} ${status}`).toBeGreaterThan(20);
        expect(a.reference).toMatch(/IS \d+/);
      }
      expect(assess(kind, 'as_designed')).toEqual({ severity: 'none', why: '', reference: '' });
    }
  });
});

describe('confidence and review order', () => {
  it('bands confidence at 0.85 and 0.6', () => {
    expect(confidenceBand(0.85)).toBe('high');
    expect(confidenceBand(0.849)).toBe('medium');
    expect(confidenceBand(0.6)).toBe('medium');
    expect(confidenceBand(0.59)).toBe('low');
    expect(confidenceText(0.55)).toBe('Low · 0.55 — take a closer look');
  });

  it('puts deviations first, most severe first, then the least sure', () => {
    const { findings } = repairCheck(
      {
        findings: [
          { mark: 1, status: 'as_designed', confidence: 0.9 },
          { mark: 2, status: 'missing', confidence: 0.9 },
          { mark: 3, status: 'missing', confidence: 0.7 },
        ],
      },
      marked,
    );
    expect(reviewOrder(findings).map((f) => f.n)).toEqual([2, 3, 1]);
  });
});

describe('what a finding passes on', () => {
  const base = repairCheck({ findings: [{ mark: 1, status: 'missing', confidence: 0.9 }] }, marked).findings[0];

  it('passedOn drops a stored position and size, and nothing else', () => {
    if (!base) throw new Error('no finding');
    const stored = { ...base, offsetCm: 40, direction: 'right' as const };
    const out = passedOn(stored);
    expect(out).not.toHaveProperty('offsetCm');
    expect(out).not.toHaveProperty('direction');
    expect(out).toEqual(base);
  });

  it('counts one look, or two when a second look took part', () => {
    for (const secondLook of ['agreed', 'cleared', 'unsure', 'raised'] as const) expect(looksOf({ status: 'missing', secondLook })).toBe(2);
    expect(looksOf({ status: 'as_designed', secondLook: 'none' })).toBe(1);
  });

  it('says in one place that this build is repaired and sees by eye', () => {
    expect(REPAIRED).toBe(true);
    expect(FINDING_BASIS).toBe('seen_by_eye');
  });
});

describe('the words sent to the model', () => {
  const source = readFileSync(new URL('../server/prompts.ts', import.meta.url), 'utf8');
  const section = (name: string) => {
    const start = source.indexOf(`export const ${name} = \``);
    return source.slice(start, source.indexOf('`;', start));
  };

  it('asks for built, missing or cannot judge and nothing about position or size', () => {
    const look = section('LOOK_SYSTEM');
    for (const word of ['"as_designed"', '"missing"', '"cannot_judge"']) expect(look).toContain(word);
    for (const word of ['shifted', 'different', 'offset_cm', 'direction"']) expect(look).not.toContain(word);
  });

  it('does not tell the report that a pass matches the drawings', () => {
    expect(section('REPORT_SYSTEM')).not.toContain('match the drawings');
  });
});
