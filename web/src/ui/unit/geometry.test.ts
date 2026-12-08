/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cells, cropBox, cropSize, inCrop } from './geometry';

const near = (got: readonly number[], want: readonly number[]) => {
  expect(got).toHaveLength(want.length);
  got.forEach((v, i) => expect(v).toBeCloseTo(want[i]!, 10));
};

describe('the plate crop', () => {
  it('grows the box by 15% of its width and height on each side', () => {
    near(cropBox([0.4, 0.4, 0.6, 0.5]), [0.37, 0.385, 0.63, 0.515]);
  });

  it('clamps a box at the edge of the picture', () => {
    near(cropBox([0, 0, 0.2, 0.1]), [0, 0, 0.23, 0.115]);
    near(cropBox([0.9, 0.95, 1, 1]), [0.885, 0.9425, 1, 1]);
    near(cropBox([0, 0, 1, 1]), [0, 0, 1, 1]);
  });

  it('places a box of the photo in fractions of the crop', () => {
    const plate: [number, number, number, number] = [0.4, 0.4, 0.6, 0.5];
    const inside = inCrop(plate, cropBox(plate));
    near(inside, [0.03 / 0.26, 0.015 / 0.13, 0.23 / 0.26, 0.115 / 0.13]);
    expect(inside[0]).toBeCloseTo(0.1153846, 6);
    expect(inside[1]).toBeCloseTo(0.1153846, 6);
    expect(inside[2]).toBeCloseTo(0.8846153, 6);
    expect(inside[3]).toBeCloseTo(0.8846153, 6);
  });

  it('takes the crop size from the stored photo and the plate box', () => {
    expect(cropSize({ width: 4000, height: 3000, plate: { box: [0.4, 0.4, 0.6, 0.5] } })).toEqual({ width: 1040, height: 390 });
    expect(cropSize({ width: 4000, height: 3000, plate: {} })).toEqual({ width: 4000, height: 3000 });
  });
});

describe('the character cells', () => {
  it('has one cell per character', () => {
    expect(cells('K24-07731')).toHaveLength(9);
    expect(cells('K24-07731')[3]).toBe('-');
    expect(cells('')).toEqual([]);
  });

  it('never splits a code point', () => {
    expect(cells('A\u{1D7D8}B')).toEqual(['A', '\u{1D7D8}', 'B']);
    expect(cells('é')).toEqual(['e', '́']);
    expect(cells('\u{1F600}')).toHaveLength(1);
  });
});

describe('unit.css', () => {
  const css = readFileSync(resolve(__dirname, 'unit.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

  it('holds no hex colour and no literal background', () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/background:\s*#/);
  });

  it('starts every rule with a class of its own', () => {
    // Selectors are what stands before a `{` that is not an at-rule's own.
    const selectors = [...css.matchAll(/(?:^|[}{])\s*([^{}@]+?)\s*\{/g)].map((m) => m[1]!).flatMap((s) => s.split(',').map((x) => x.trim()));
    expect(selectors.length).toBeGreaterThan(30);
    for (const s of selectors) expect(s, s).toMatch(/^\.un-/);
  });
});
