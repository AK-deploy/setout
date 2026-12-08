import { describe, expect, it } from 'vitest';
import { CheckMetaSchema, MarkSchema, RunViewSchema } from './api.js';

const mark = {
  n: 1,
  elementId: 'duct-1',
  box: [0.1, 0.1, 0.5, 0.5],
  hull: [
    [0.1, 0.1],
    [0.5, 0.1],
    [0.3, 0.5],
  ],
  area: 0.12,
};

const view = { focalPx: 1248, atM: 19.2, eye: [3, -8], towards: [0, 1] };

describe('MarkSchema depth', () => {
  it('accepts a mark with depth and one without', () => {
    expect(MarkSchema.safeParse({ ...mark, depth: 12.4 }).success).toBe(true);
    expect(MarkSchema.safeParse(mark).success).toBe(true);
  });
  it('rejects a negative depth', () => {
    expect(MarkSchema.safeParse({ ...mark, depth: -1 }).success).toBe(false);
  });
});

describe('RunViewSchema', () => {
  it('accepts the required fields, and with the optional ones', () => {
    expect(RunViewSchema.safeParse(view).success).toBe(true);
    expect(RunViewSchema.safeParse({ ...view, outlineErrorCm: 17, codeDistanceM: 1.6 }).success).toBe(true);
  });
  it('rejects a zero focal length and a three-number eye', () => {
    expect(RunViewSchema.safeParse({ ...view, focalPx: 0 }).success).toBe(false);
    expect(RunViewSchema.safeParse({ ...view, eye: [3, -8, 1] }).success).toBe(false);
  });
});

describe('CheckMetaSchema view', () => {
  const meta = {
    projectId: 'p1',
    anchorId: 'a1',
    source: 'virtual',
    marks: [mark],
    width: 640,
    height: 480,
  };
  it('parses a meta without view unchanged', () => {
    expect(CheckMetaSchema.parse(meta)).toEqual(meta);
  });
  it('keeps the view when present', () => {
    expect(CheckMetaSchema.parse({ ...meta, view }).view).toEqual(view);
  });
});
