import { describe, expect, it } from 'vitest';
import type { AnchorPlacement } from '../../../../shared/api';
import { FACE_OF, MAX_SHEETS, PLACEMENT_OF, SHEET_HEIGHTS_M, toggleSheet } from './plan';

describe('pressing a column', () => {
  it('puts a sheet on it and takes it off again', () => {
    const one = toggleSheet([], 'B2');
    expect(one).toEqual([{ node: 'B2', face: 'south', height: 1.3 }]);
    expect(toggleSheet(one, 'B2')).toEqual([]);
  });

  it('leaves the other sheets where they are', () => {
    const two: AnchorPlacement[] = [
      { node: 'A1', face: 'north', height: 1.0 },
      { node: 'C4', face: 'east', height: 1.6 },
    ];
    expect(toggleSheet(two, 'A1')).toEqual([{ node: 'C4', face: 'east', height: 1.6 }]);
    expect(toggleSheet(two, 'B2')).toHaveLength(3);
  });

  it('puts no ninth sheet on', () => {
    const eight: AnchorPlacement[] = Array.from({ length: MAX_SHEETS }, (_, i) => ({ node: `A${i + 1}`, face: 'south', height: 1.3 }));
    expect(toggleSheet(eight, 'B1')).toEqual(eight);
    expect(toggleSheet(eight, 'A1')).toHaveLength(7);
  });
});

describe('faces and heights', () => {
  it('names the faces the way a person stands', () => {
    expect(FACE_OF).toEqual({ south: 'front', north: 'rear', west: 'left', east: 'right' });
    for (const [placement, word] of Object.entries(FACE_OF)) expect(PLACEMENT_OF[word]).toBe(placement);
  });

  it('offers three heights', () => {
    expect([...SHEET_HEIGHTS_M]).toEqual([1.0, 1.3, 1.6]);
  });
});
