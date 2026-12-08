import { describe, expect, it } from 'vitest';
import { demoProject } from '../demo.js';
import { partsOf } from '../scene/parts.js';
import { MIN_AREA, SCOPES, chooseMarks, convexHull } from './marks.js';
import { type Seen, readIds } from './visible.js';

const project = demoProject();
const scope = (id: string) => SCOPES.find((s) => s.id === id) ?? SCOPES[0]!;

function seenAll(area = 0.01, step = 1e-6): Map<number, Seen> {
  return new Map(
    project.elements.map((_, i) => [i + 1, { index: i + 1, pixels: 1000, area: area + i * step, box: [0.1, 0.1, 0.2, 0.2], at: [(i % 40) / 40, (i % 7) / 7] } as Seen]),
  );
}

describe('readIds', () => {
  it('finds each element’s pixels, box and a point on it, with rows flipped', () => {
    const w = 8;
    const h = 4;
    const px = new Uint8Array(w * h * 4);
    const set = (x: number, yTop: number, id: number) => {
      const row = h - 1 - yTop;
      px[(row * w + x) * 4] = id & 255;
      px[(row * w + x) * 4 + 1] = id >> 8;
    };
    for (let x = 0; x < 4; x++) set(x, 0, 3);
    // An L shape whose centroid is not on it.
    for (let y = 1; y < 4; y++) set(7, y, 300);
    for (let x = 4; x < 7; x++) set(x, 3, 300);
    const seen = readIds(px, w, h);
    expect([...seen.keys()].sort((a, b) => a - b)).toEqual([3, 300]);
    expect(seen.get(3)).toMatchObject({ pixels: 4, area: 4 / 32, box: [0, 0, 0.5, 0.25] });
    const l = seen.get(300);
    expect(l?.pixels).toBe(6);
    expect(l?.box).toEqual([0.5, 0.25, 1, 1]);
    const atX = Math.floor((l?.at[0] ?? 0) * w);
    const atY = Math.floor((l?.at[1] ?? 0) * h);
    expect(atX === 7 || atY === 3).toBe(true);
  });

  it('returns nothing for an empty picture', () => {
    expect(readIds(new Uint8Array(16 * 4), 4, 4).size).toBe(0);
  });
});

describe('chooseMarks', () => {
  it('numbers everything in view, 1 to n with no gaps, up to the limit', () => {
    const { marks, leftOut } = chooseMarks(project.elements, seenAll(), scope('auto'));
    expect(marks).toHaveLength(96);
    expect(leftOut).toBe(project.elements.length - 96);
    expect(marks.map((m) => m.n)).toEqual(Array.from({ length: 96 }, (_, i) => i + 1));
    expect(new Set(marks.map((m) => m.element.id)).size).toBe(96);
  });

  it('numbers fall protection and structure first, left to right within a kind', () => {
    const { marks } = chooseMarks(project.elements, seenAll(), scope('auto'));
    expect(marks[0]?.element.kind).toBe('guardrail');
    const kinds = marks.map((m) => m.element.kind);
    expect(kinds.indexOf('column')).toBeLessThan(kinds.indexOf('beam'));
    expect(kinds.indexOf('beam')).toBeLessThan(kinds.lastIndexOf('wall'));
    const xs = marks.filter((m) => m.element.kind === 'column').map((m) => m.at[0]);
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);
  });

  it('leaves out the smallest elements first when the view holds too many', () => {
    const seen = seenAll();
    const { marks } = chooseMarks(project.elements, seen, scope('auto'), 'all', 20);
    expect(marks).toHaveLength(20);
    const kept = Math.min(...marks.map((m) => m.area));
    const dropped = project.elements.map((_, i) => seen.get(i + 1)?.area ?? 0).filter((a) => !marks.some((m) => m.area === a));
    expect(Math.max(...dropped)).toBeLessThanOrEqual(kept);
  });

  it('keeps to the scope and the storey asked for', () => {
    const safety = chooseMarks(project.elements, seenAll(), scope('safety')).marks;
    expect(safety.every((m) => ['guardrail', 'scaffold', 'props', 'slab'].includes(m.element.kind))).toBe(true);
    const first = chooseMarks(project.elements, seenAll(), scope('structure'), 1).marks;
    expect(first.length).toBeGreaterThan(0);
    expect(first.every((m) => m.element.storey === 1)).toBe(true);
  });

  it('does not judge an element that is mostly hidden behind others', () => {
    const seen = seenAll();
    // The first three elements show a tenth, four tenths and all of themselves.
    (seen.get(1) as Seen).whole = (seen.get(1) as Seen).pixels * 10;
    (seen.get(2) as Seen).whole = (seen.get(2) as Seen).pixels / 0.4;
    (seen.get(3) as Seen).whole = (seen.get(3) as Seen).pixels;
    const { marks, hidden } = chooseMarks(project.elements, seen, scope('auto'), 'all', 200);
    expect(hidden).toBe(1);
    const ids = new Set(marks.map((m) => m.element.id));
    expect(ids.has(project.elements[0]?.id ?? '')).toBe(false);
    expect(ids.has(project.elements[1]?.id ?? '')).toBe(true);
    expect(ids.has(project.elements[2]?.id ?? '')).toBe(true);
  });

  it('leaves out elements too small to judge', () => {
    expect(chooseMarks(project.elements, seenAll(MIN_AREA / 10, 0), scope('auto')).marks).toHaveLength(0);
    expect(chooseMarks(project.elements, new Map(), scope('auto'))).toEqual({ marks: [], leftOut: 0, hidden: 0 });
  });
});

describe('convexHull', () => {
  it('drops interior points and keeps the corners', () => {
    const hull = convexHull([[0, 0], [4, 0], [4, 3], [0, 3], [2, 1], [1, 2], [2, 0]]);
    expect(hull).toHaveLength(4);
    expect(new Set(hull.map((p) => p.join(',')))).toEqual(new Set(['0,0', '4,0', '4,3', '0,3']));
  });
});

describe('element parts', () => {
  it('draws every element from at least one piece that stays inside its box', () => {
    for (const el of project.elements) {
      const parts = partsOf(el);
      expect(parts.length, el.id).toBeGreaterThan(0);
      const slack = 0.16;
      for (const part of parts) {
        const pts = part.shape === 'box' ? [part.center] : [part.from, part.to];
        for (const p of pts) {
          for (let axis = 0; axis < 3; axis++) {
            expect(Math.abs((p[axis] ?? 0) - (el.center[axis] ?? 0)), `${el.id} axis ${axis}`).toBeLessThanOrEqual((el.size[axis] ?? 0) / 2 + slack);
          }
        }
      }
    }
  });

  it('cuts a window out of a wall that has one', () => {
    const wall = project.elements.find((e) => e.id === 'WAL-S0-C1-C2');
    expect(wall && partsOf(wall)).toHaveLength(4);
    const side = project.elements.find((e) => e.id === 'WAL-S0-A1-B1');
    expect(side && partsOf(side)).toHaveLength(1);
  });
});
