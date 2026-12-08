// Pure code, safe in a browser: no `node:` import, no `process`.
import { describe, expect, it } from 'vitest';
import { GROUPS, ON_NO_ORDER, caseNumber, groupOf, halfOf, parseCase, planNotes, setOf, type Case } from './case.js';

const S3_FULL = {
  id: 'S3-014',
  unit: 'CH-02',
  true_place: 'P-1',
  true_spot_mm: [69, 63],
  plate_text: ['WC-350-A', 'K24-07731'],
  plate_text_again: ['WC-350-A', 'K24-07731'],
  plate_kind: 'printed',
  true_record: 'PO 1045 line 3, CH-02',
};

function problemsOf(input: unknown, fileId?: string): string[] {
  const r = parseCase(input, fileId);
  if (r.ok) throw new Error('expected a problem');
  return r.problems;
}

describe('case ids and the seal', () => {
  it('reads set and number from an id', () => {
    expect(setOf('S1-P2')).toBe('S1');
    expect(caseNumber('S1-P2')).toBe(2);
    expect(caseNumber('S3-014')).toBe(14);
    expect(() => setOf('S4-001')).toThrow();
    expect(() => caseNumber('S2-1')).toThrow();
  });

  it('seals the middle two of every four', () => {
    for (const id of ['S1-P1', 'S1-P4', 'S2-001', 'S2-004', 'S3-060']) expect(halfOf(id)).toBe('open');
    for (const id of ['S1-P2', 'S1-P3', 'S2-002', 'S2-003', 'S3-058']) expect(halfOf(id)).toBe('sealed');
  });

  it('seals half of every group of the plan', () => {
    const expected = { S2: [40, 24, 18, 18], S3: [8, 8, 4, 4, 2, 4] } as const;
    for (const set of ['S2', 'S3'] as const) {
      GROUPS[set].forEach(([, from, to], i) => {
        let sealed = 0;
        for (let n = from; n <= to; n++) if (halfOf(`${set}-${String(n).padStart(3, '0')}`) === 'sealed') sealed++;
        expect(sealed).toBe(expected[set][i]);
        expect(sealed * 2).toBe(to - from + 1);
      });
    }
  });

  it('puts a case in its group by number', () => {
    expect(groupOf('S3-053')).toBe('household');
    expect(groupOf('S2-129')).toBe('off');
    expect(groupOf('S3-061')).toBeUndefined();
    expect(groupOf('S1-P1')).toBeUndefined();
  });
});

describe('parseCase', () => {
  it('reads a structure view', () => {
    expect(parseCase({ id: 'S1-P2', view: 'P2' })).toEqual({ ok: true, case: { set: 'S1', id: 'S1-P2', view: 'P2' } });
    expect(problemsOf({ id: 'S1-P2', view: 'P3' }).join(' ')).toMatch(/S1-P2: .*view/);
    expect(problemsOf({ id: 'S1-P2', view: 'P2', true_place: 'P-1' }).join(' ')).toContain('true_place');
  });

  it('reads a table still', () => {
    const r = parseCase(S3_FULL, 'S3-014');
    expect(r.ok).toBe(true);
    if (r.ok && r.case.set === 'S3') {
      expect(r.case.plate).toEqual({ text: ['WC-350-A', 'K24-07731'], kind: 'printed', true_record: 'PO 1045 line 3, CH-02' });
      expect(r.case.true_spot_mm).toEqual([69, 63]);
    }
  });

  it('will not take a plate typed two ways', () => {
    const p = problemsOf({ ...S3_FULL, plate_text_again: ['WC-350-A', 'K24-O7731'] });
    expect(p).toEqual(['S3-014: plate_text and plate_text_again differ at line 2. Read the plate again before the shot.']);
  });

  it('knows a household plate and the box on no order', () => {
    const household = { ...S3_FULL, plate_kind: 'household', unit: 'none', true_record: ON_NO_ORDER };
    expect(parseCase({ ...household, unit: 'CH-01' }).ok).toBe(false);
    expect(parseCase(household).ok).toBe(true);
    expect(parseCase({ ...S3_FULL, unit: 'none', true_record: 'On no order' }).ok).toBe(true);
    expect(parseCase({ ...S3_FULL, unit: 'CH-02', true_record: 'On no order' }).ok).toBe(false);
    expect(parseCase({ ...S3_FULL, unit: 'CH-02', true_record: 'PO 1045 line 3, CH-01' }).ok).toBe(false);
  });

  it('needs no spot when there is no sheet', () => {
    const { true_spot_mm: _spot, ...noSpot } = S3_FULL;
    expect(parseCase({ ...noSpot, true_place: 'no_sheet' }).ok).toBe(true);
    expect(problemsOf({ ...noSpot, true_place: 'P-1' }).join(' ')).toContain('true_spot_mm');
  });

  it('catches a mistyped field', () => {
    const { true_place: _place, ...rest } = S3_FULL;
    const p = problemsOf({ ...rest, id: 'S3-001', true_palce: 'P-1' });
    expect(p.join(' ')).toContain('S3-001: unknown field "true_palce".');
  });

  it('checks the id against the file', () => {
    expect(problemsOf({ ...S3_FULL, id: 'S3-015' }, 'S3-014')).toEqual(['S3-014.json holds the id S3-015.']);
  });

  it('does not treat O and 0 as the same', () => {
    expect(parseCase({ ...S3_FULL, plate_text_again: ['WC-350-A', 'k24-07731'] }).ok).toBe(false);
  });

  it('asks a rendered case for its render and refuses a plate on it', () => {
    const s2 = { id: 'S2-001', unit: 'CH-02', true_place: 'P-1', true_spot_mm: [69, 63] };
    expect(problemsOf(s2).join(' ')).toContain('render is required');
    const render = {
      seed: 1,
      group: 'planned',
      box: { label: 'CH-02', size: [1, 1, 1], x: 0, z: 0, alongZ: false },
      view: { onTableM: 1, elevationDeg: 40, azimuthDeg: 0, rollDeg: 0, width: 800, height: 600, focal35: 26 },
    };
    expect(parseCase({ ...s2, render }).ok).toBe(true);
    expect(problemsOf({ ...s2, render, plate_kind: 'printed' }).join(' ')).toContain('plate_kind');
    expect(problemsOf({ ...s2, render, true_place: 'no_sheet' }).join(' ')).toContain('no_sheet');
  });

  it('reports the plan, and refuses nothing for it', () => {
    const cases: Case[] = [];
    for (let n = 1; n <= 60; n++) {
      if (n === 17 || n === 18) continue;
      const id = `S3-${String(n).padStart(3, '0')}`;
      const group = groupOf(id)!;
      const true_place = group === 'off' ? 'none' : group === 'line' ? 'line' : group === 'no_sheet' ? 'no_sheet' : 'P-1';
      const household = group === 'household';
      const raw = {
        ...S3_FULL,
        id,
        true_place: group === 'off' && n === 33 ? 'P-1' : true_place,
        ...(household ? { plate_kind: 'household', unit: 'none', true_record: ON_NO_ORDER } : {}),
      };
      const r = parseCase(raw);
      expect(r.ok).toBe(true);
      if (r.ok) cases.push(r.case);
    }
    expect(cases).toHaveLength(58);
    const notes = planNotes(cases);
    expect(notes).toHaveLength(7);
    expect(notes).toContain('S3 other: 14 found of 16 planned.');
    expect(notes.some((l) => l.startsWith('S3-033:') && l.includes('off'))).toBe(true);
    expect(notes.filter((l) => l.startsWith('S3 '))).toHaveLength(6);
  });
});
