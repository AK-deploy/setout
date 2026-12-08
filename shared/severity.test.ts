import { describe, expect, it } from 'vitest';
import { EQUIPMENT_KINDS, STRUCTURE_KINDS } from './types.js';
import { KIND_LABEL, PRIORITY, assess } from './severity.js';

describe('severity tables', () => {
  it('equipment has no severity', () => {
    const none = { severity: 'none', why: '', reference: '' };
    expect(assess('pad', 'missing')).toEqual(none);
    expect(assess('unit', 'different')).toEqual(none);
  });

  it('every kind has a label and a priority', () => {
    const kinds = [...STRUCTURE_KINDS, ...EQUIPMENT_KINDS];
    expect(kinds).toHaveLength(12);
    for (const kind of kinds) {
      expect(typeof KIND_LABEL[kind]).toBe('string');
      expect(KIND_LABEL[kind].length).toBeGreaterThan(0);
      expect(typeof PRIORITY[kind]).toBe('number');
    }
    expect(new Set(kinds.map((k) => PRIORITY[k])).size).toBe(12);
  });
});
