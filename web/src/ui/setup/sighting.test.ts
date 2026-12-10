import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CheckRun } from '../../../../shared/api';
import { demoProject } from '../../../../shared/demo';
import type { Finding } from '../../../../shared/findings';
import { cueSeen, firstElement, hasPressed, markCueSeen, markPressed, sightOf, stepElement } from './sighting';

const { elements, levels } = demoProject();
const byId = (id: string) => {
  const el = elements.find((e) => e.id === id);
  if (!el) throw new Error(`no element ${id}`);
  return el;
};

const finding = (n: number, elementId: string, status: string, extra: Record<string, unknown> = {}): Finding =>
  ({ n, elementId, kind: 'column', label: elementId, status, severity: 'high', confidence: 0.9, note: '', why: '', reference: '', ...extra }) as unknown as Finding;
const run = (mode: 'live' | 'standin', findings: Finding[]): Pick<CheckRun, 'mode' | 'findings'> => ({ mode, findings });
const decision = { verdict: 'confirmed', at: '2026-12-01T10:00:00.000Z' };

describe('the first part', () => {
  const open19 = finding(19, 'COL-S2-B3', 'missing');
  const pass = finding(1, 'COL-S0-A1', 'as_designed');

  it('is the first ground-floor column with no check', () => {
    expect(firstElement(elements)?.id).toBe('COL-S0-A1');
  });

  it('is the worst open finding of the last check', () => {
    expect(firstElement(elements, run('live', [pass, open19]))?.id).toBe('COL-S2-B3');
  });

  it('passes over a finding that carries a decision', () => {
    const second = finding(20, 'GRD-S1-C1-C2', 'cannot_judge', { severity: 'medium' });
    const decided = finding(19, 'COL-S2-B3', 'missing', { decision });
    expect(firstElement(elements, run('live', [pass, decided, second]))?.id).toBe('GRD-S1-C1-C2');
  });

  it('ignores a stand-in run', () => {
    expect(firstElement(elements, run('standin', [open19]))?.id).toBe('COL-S0-A1');
  });

  it('passes over a finding whose element is not in the project', () => {
    expect(firstElement(elements, run('live', [finding(5, 'COL-S9-Z9', 'missing')]))?.id).toBe('COL-S0-A1');
  });

  it('is the first element given when there is no ground-floor column', () => {
    const upper = elements.filter((e) => !(e.kind === 'column' && e.storey === 0));
    expect(firstElement(upper)).toBe(upper[0]);
  });
});

describe('the next and the previous part', () => {
  const all = () => true;

  it('steps through the schedule order', () => {
    expect(stepElement(elements, all, 'COL-S0-A1', 1)).toBe(elements[elements.findIndex((e) => e.id === 'COL-S0-A1') + 1]);
    const at = elements.findIndex((e) => e.id === 'COL-S0-B1');
    expect(stepElement(elements, all, 'COL-S0-B1', -1)).toBe(elements[at - 1]);
  });

  it('goes round the ends', () => {
    const first = elements[0]!;
    const last = elements[elements.length - 1]!;
    expect(stepElement(elements, all, first.id, -1)).toBe(last);
    expect(stepElement(elements, all, last.id, 1)).toBe(first);
  });

  it('starts at an end from an id that is not shown', () => {
    const two = (e: { storey: number }) => e.storey === 2;
    const list = elements.filter(two);
    expect(stepElement(elements, two, 'COL-S0-A1', 1)).toBe(list[0]);
    expect(stepElement(elements, two, 'COL-S0-A1', -1)).toBe(list[list.length - 1]);
    expect(stepElement(elements, two, undefined, 1)).toBe(list[0]);
  });

  it('gives nothing for an empty list', () => {
    expect(stepElement(elements, () => false, 'COL-S0-A1', 1)).toBeUndefined();
    expect(stepElement([], all, undefined, -1)).toBeUndefined();
  });
});

describe('the tag', () => {
  it('gives a column its floor level', () => {
    expect(sightOf(byId('COL-S2-B3'), levels)).toEqual({ mark: 'B3', level: '+6.450' });
    expect(sightOf(byId('COL-S0-C2'), levels)).toEqual({ mark: 'C2', level: '+0.450' });
  });

  it('gives a beam the level its top reaches', () => {
    expect(sightOf(byId('BM-S1-C2-C3'), levels)).toEqual({ mark: 'C2-C3', level: '+6.450' });
  });

  it('gives a scaffold no level', () => {
    const scaffold = elements.find((e) => e.kind === 'scaffold');
    expect(scaffold?.grid).toBe('A1-B1');
    const tag = sightOf(scaffold!, levels);
    expect(tag).toEqual({ mark: 'A1-B1' });
    expect('level' in tag).toBe(false);
  });

  it('gives a part of a storey the project does not have no level', () => {
    const tag = sightOf({ ...byId('COL-S2-B3'), storey: 9 }, levels.slice(0, 5));
    expect(tag).toEqual({ mark: 'B3' });
    expect('level' in tag).toBe(false);
  });
});

describe('what a session remembers', () => {
  afterEach(() => vi.unstubAllGlobals());

  const mapStub = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
  };

  it('remembers the cue per model and the first press', () => {
    vi.stubGlobal('sessionStorage', mapStub());
    expect(cueSeen('shanti-a')).toBe(false);
    markCueSeen('shanti-a');
    expect(cueSeen('shanti-a')).toBe(true);
    expect(cueSeen('other')).toBe(false);
    expect(hasPressed()).toBe(false);
    markPressed();
    expect(hasPressed()).toBe(true);
  });

  it('reads false and writes nothing when storage refuses', () => {
    const boom = () => {
      throw new Error('refused');
    };
    vi.stubGlobal('sessionStorage', { getItem: boom, setItem: boom });
    expect(cueSeen('shanti-a')).toBe(false);
    expect(hasPressed()).toBe(false);
    expect(() => markCueSeen('shanti-a')).not.toThrow();
    expect(() => markPressed()).not.toThrow();
  });

  it('reads false where there is no session storage', () => {
    vi.stubGlobal('sessionStorage', undefined);
    expect(cueSeen('shanti-a')).toBe(false);
    expect(hasPressed()).toBe(false);
  });
});
