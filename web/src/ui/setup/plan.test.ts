import { describe, expect, it } from 'vitest';
import type { AnchorPlacement } from '../../../../shared/api';
import { FACE_OF, MAX_SHEETS, PLACEMENT_OF, SHEET_HEIGHTS_M, planGeometry, toggleSheet } from './plan';

const gridX = [0, 3.6, 7.8, 11.4];
const gridZ = [0, 4, 8.5];

describe("the sample grid at the reference's size", () => {
  const g = planGeometry(gridX, gridZ, ['A1', 'A4']);
  const col = (grid: string) => {
    const c = g.columns.find((x) => x.grid === grid);
    if (!c) throw new Error(grid);
    return c;
  };

  it('is 45 px to the metre and as wide as the figures say', () => {
    expect(g.k).toBe(45);
    expect(g.width).toBeCloseTo(639, 6);
    expect(g.height).toBeCloseTo(490.5, 6);
    expect(g.columns).toHaveLength(12);
  });

  it('puts the sheets on A1 and A4 and writes the last number to the left of its column', () => {
    expect(col('A1')).toMatchObject({ cx: 96, cy: 78, sheet: 1, labelSide: 'start' });
    expect(col('A4').cx).toBeCloseTo(609, 6);
    expect(col('A4')).toMatchObject({ cy: 78, sheet: 2, labelSide: 'end' });
    expect(col('C4').cx).toBeCloseTo(609, 6);
    expect(col('C4').cy).toBeCloseTo(460.5, 6);
    expect(col('C4').sheet).toBeUndefined();
    expect(g.columns.filter((c) => c.sheet !== undefined)).toHaveLength(2);
  });

  it('writes the bay figures in whole millimetres, the lettered ones turned', () => {
    expect(g.bays.filter((b) => !b.turned).map((b) => b.text)).toEqual(['3600', '4200', '3600']);
    expect(g.bays.filter((b) => b.turned).map((b) => b.text)).toEqual(['4000', '4500']);
  });

  it('names the bubbles 1 to 4 and A to C', () => {
    expect(g.bubbles.map((b) => b.name)).toEqual(['1', '2', '3', '4', 'A', 'B', 'C']);
  });

  it('draws a grid line, a rule end and a tick for every grid', () => {
    expect(g.gridLines).toHaveLength(7);
    expect(g.rules).toHaveLength(2);
    expect(g.ticks).toHaveLength(7);
  });
});

describe('a narrow window keeps 48 px between columns', () => {
  it('shrinks to fit when the bays allow it', () => {
    const g = planGeometry(gridX, gridZ, [], 328);
    expect(g.k).toBeCloseTo((328 - 126) / 11.4, 9);
    expect(g.k).toBeGreaterThan(48 / 3.6);
    expect(g.width).toBeLessThanOrEqual(328);
  });

  it('stops at 48 px over the narrowest bay and then scrolls', () => {
    const wide = Array.from({ length: 13 }, (_, i) => i * 1.5);
    const g = planGeometry(wide, [0, 4], [], 328);
    expect(g.k).toBe(32);
    expect(g.width).toBeGreaterThan(328);
  });
});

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
