import { describe, expect, it } from 'vitest';
import { CheckMetaSchema, MarkSchema, ProjectCreateSchema, ReportRequestSchema, RunViewSchema } from './api.js';
import { DEMO_SPEC } from './demo.js';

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
  it('accepts a photograph figure for a simulated view, and refuses a negative one', () => {
    expect(RunViewSchema.safeParse({ ...view, photoErrorCm: 17 }).success).toBe(true);
    expect(RunViewSchema.safeParse({ ...view, photoErrorCm: -1 }).success).toBe(false);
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

describe('ProjectCreateSchema equipment and floor sheets', () => {
  const body = {
    name: 'Sample job',
    spec: DEMO_SPEC,
    anchors: [{ node: 'B2', face: 'north', height: 1.2 }],
  };
  const equipment = {
    rooms: [{ name: 'Plant room', level: 1, bays: ['A1-B2'] }],
    pads: [
      { id: 'P-1', level: 1, x: 4, z: 4, sizeX: 5.1, sizeZ: 2.1, height: 0.15 },
      { id: 'P-2', level: 1, x: 12, z: 4, sizeX: 2.1, sizeZ: 5.1, height: 0.15 },
    ],
    units: [{ tag: 'CH-01', model: 'M-100', length: 4.5, width: 1.5, height: 2, pad: 'P-1' }],
  };
  const sheet = { level: 1, codeX: 3, codeZ: 2 };

  it('parses a body without the new fields, and leaves them out of the result', () => {
    const r = ProjectCreateSchema.safeParse(body);
    expect(r.success).toBe(true);
    if (r.success) {
      expect('equipment' in r.data).toBe(false);
      expect('floorSheets' in r.data).toBe(false);
    }
  });
  it('parses a body with two pads, one unit and one floor sheet', () => {
    const r = ProjectCreateSchema.safeParse({ ...body, equipment, floorSheets: [sheet] });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.equipment?.pads).toHaveLength(2);
      expect(r.data.equipment?.units).toHaveLength(1);
      expect(r.data.floorSheets).toEqual([sheet]);
    }
  });
  it('rejects nine floor sheets and accepts eight', () => {
    const many = (n: number) => Array.from({ length: n }, () => sheet);
    expect(ProjectCreateSchema.safeParse({ ...body, floorSheets: many(9) }).success).toBe(false);
    expect(ProjectCreateSchema.safeParse({ ...body, floorSheets: many(8) }).success).toBe(true);
  });
});

describe('ReportRequestSchema day', () => {
  const request = { projectId: 'shanti-a', language: 'en', tzOffsetMinutes: -330 };
  it('refuses a day that is not a calendar day', () => {
    expect(ReportRequestSchema.safeParse({ ...request, day: '2026-13-45' }).success).toBe(false);
    expect(ReportRequestSchema.safeParse({ ...request, day: '2026-02-31' }).success).toBe(false);
  });
  it('accepts a real day', () => {
    expect(ReportRequestSchema.safeParse({ ...request, day: '2026-12-09' }).success).toBe(true);
  });
});
