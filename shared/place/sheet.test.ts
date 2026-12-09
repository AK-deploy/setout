import { describe, expect, it } from 'vitest';
import { AnchorError, floorSheetAnchors } from '../anchors.js';
import type { Equipment } from '../equipment.js';
import type { Anchor } from '../types.js';
import { modelToSheet, flatFrame } from './flat.js';
import { jobProject } from './job.js';
import { SAMPLE_JOB } from './sample.js';
import { A4_LANDSCAPE_MM, FLOOR_SCALE, type RectMm, floorSheetId, floorSheetPrint, isFloorSheet, spotOnSheetMm } from './sheet.js';

const project = jobProject(SAMPLE_JOB);
const f3 = project.anchors.find((a) => a.id === 'F3') as Anchor;

const near = (a: RectMm, b: RectMm) => {
  expect(a.x).toBeCloseTo(b.x, 9);
  expect(a.y).toBeCloseTo(b.y, 9);
  expect(a.width).toBeCloseTo(b.width, 9);
  expect(a.height).toBeCloseTo(b.height, 9);
};

const inside = (r: RectMm, x: number, y: number) => x > r.x && x < r.x + r.width && y > r.y && y < r.y + r.height;
const touches = (a: RectMm, b: RectMm) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

describe('the floor sheet', () => {
  it('names a sheet and knows one', () => {
    expect(floorSheetId(3)).toBe('F3');
    expect(isFloorSheet(f3)).toBe(true);
    expect(isFloorSheet(jobProject(SAMPLE_JOB).anchors[0] as Anchor)).toBe(true);
    expect(isFloorSheet({ ...f3, floor: undefined })).toBe(false);
    expect(FLOOR_SCALE).toBe(50);
    expect(A4_LANDSCAPE_MM).toEqual({ width: 297, height: 210 });
  });

  it('prints the Level 3 plant room on one A4 page', () => {
    const print = floorSheetPrint(project, f3);
    expect(print.page).toEqual({ width: 297, height: 210 });
    expect(print.scale).toBe(50);
    near(print.outline, { x: 28.5, y: 15, width: 240, height: 180 });
    near(print.code, { x: 198.5, y: 120, width: 60, height: 60 });
    near(print.codeClear, { x: 190.5, y: 112, width: 76, height: 76 });
    expect(print.pads.map((p) => p.id)).toEqual(['P-1', 'P-3', 'P-4']);
    near(print.pads.find((p) => p.id === 'P-1')!.rect, { x: 46.5, y: 111, width: 102, height: 42 });
    near(print.pads.find((p) => p.id === 'P-3')!.rect, { x: 40.5, y: 43, width: 114, height: 56 });
    near(print.pads.find((p) => p.id === 'P-4')!.rect, { x: 192.5, y: 36, width: 72, height: 48 });
    for (const pad of print.pads) {
      expect(touches(pad.rect, print.codeClear)).toBe(false);
      // The tag sits inside its pad, 2 mm from the left edge and 1.5 mm above the front edge.
      expect(pad.tagAt[0]).toBeCloseTo(pad.rect.x + 2, 9);
      expect(pad.tagAt[1]).toBeCloseTo(pad.rect.y + pad.rect.height - 1.5, 9);
    }
    // One line per grid line, cut where it would cross the white round the code.
    expect(print.gridLines.length).toBeGreaterThanOrEqual(project.gridX.length + project.gridZ.length);
    for (const l of print.gridLines) {
      const steps = 200;
      for (let i = 0; i <= steps; i++) {
        const x = l.x1 + ((l.x2 - l.x1) * i) / steps;
        const y = l.y1 + ((l.y2 - l.y1) * i) / steps;
        expect(inside(print.codeClear, x, y)).toBe(false);
      }
    }
    expect(print.captions).toEqual([
      { en: 'Level 3 plant room', hi: 'लेवल 3 प्लांट रूम' },
      { en: 'Table model at 1:50', hi: 'टेबल मॉडल, 1:50' },
      { en: 'Plant building, sample job', hi: 'प्लांट बिल्डिंग, सैंपल जॉब' },
    ]);
  });

  it('leaves out the sample caption when the project is not a sample', () => {
    const print = floorSheetPrint({ ...project, sample: false }, f3);
    expect(print.captions.map((c) => c.en)).toEqual(['Level 3 plant room', 'Table model at 1:50']);
  });

  it('refuses a sheet that is not a floor sheet', () => {
    expect(() => floorSheetPrint(project, { ...f3, floor: undefined })).toThrow('Sheet F3 is not a floor sheet.');
  });

  it('agrees with the frame', () => {
    const print = floorSheetPrint(project, f3);
    const frame = flatFrame(f3, project);
    const centre: [number, number] = [228.5, 150];
    const pads = project.equipment!.pads.filter((p) => p.level === 3);
    for (const pad of pads) {
      const printed = print.pads.find((p) => p.id === pad.id)!.rect;
      for (const [cx, cz, px, py] of [
        [pad.x - pad.sizeX / 2, pad.z - pad.sizeZ / 2, printed.x, printed.y],
        [pad.x + pad.sizeX / 2, pad.z - pad.sizeZ / 2, printed.x + printed.width, printed.y],
        [pad.x + pad.sizeX / 2, pad.z + pad.sizeZ / 2, printed.x + printed.width, printed.y + printed.height],
        [pad.x - pad.sizeX / 2, pad.z + pad.sizeZ / 2, printed.x, printed.y + printed.height],
      ] as [number, number, number, number][]) {
        const sheet = modelToSheet(frame, [cx, f3.position[1], cz]);
        expect((px - centre[0]) / 1000).toBeCloseTo(sheet[0], 9);
        expect(-(py - centre[1]) / 1000).toBeCloseTo(sheet[1], 9);
      }
    }
  });

  it('measures a spot from the corner of the code', () => {
    const a = spotOnSheetMm(f3, 10.0, 6.75);
    expect(a[0]).toBeCloseTo(30, 9);
    expect(a[1]).toBeCloseTo(30, 9);
    const b = spotOnSheetMm(f3, 3.45, 5.85);
    expect(b[0]).toBeCloseTo(-101, 9);
    expect(b[1]).toBeCloseTo(12, 9);
  });
});

describe('floorSheetAnchors', () => {
  const spec = SAMPLE_JOB.spec;
  const eq = SAMPLE_JOB.equipment;

  it('refuses a sheet that cannot be printed', () => {
    const refuses = (sheets: { level: number; codeX: number; codeZ: number }[], equipment: Equipment, s = spec) => {
      try {
        floorSheetAnchors(s, equipment, sheets);
      } catch (error) {
        expect(error).toBeInstanceOf(AnchorError);
        return (error as Error).message;
      }
      throw new Error('was not refused');
    };
    expect(refuses([{ level: 3, codeX: 10, codeZ: 6.75 }, { level: 3, codeX: 10, codeZ: 6.75 }], eq)).toBe('Level 3 has two floor sheets.');
    expect(refuses([{ level: 7, codeX: 10, codeZ: 6.75 }], eq)).toBe('There is no floor at Level 7.');
    const wide = { ...spec, baysX: [4, 4, 4, 4], baysZ: [4.5, 4.5] };
    expect(refuses([{ level: 3, codeX: 10, codeZ: 6.75 }], eq, wide)).toBe('This floor is 16 by 9 m. At 1:50 it does not fit one A4 page (13.85 by 9.5 m at most).');
    const deep = { ...spec, baysZ: [5, 5.5] };
    expect(refuses([{ level: 3, codeX: 10, codeZ: 6.75 }], eq, deep)).toBe('This floor is 12 by 10.5 m. At 1:50 it does not fit one A4 page (13.85 by 9.5 m at most).');
    expect(refuses([{ level: 3, codeX: 1, codeZ: 6.75 }], eq)).toBe('The code of the Level 3 floor sheet reaches outside the floor.');
    expect(refuses([{ level: 3, codeX: 5, codeZ: 6.75 }], eq)).toBe('The code of the Level 3 floor sheet lies on pad P-1.');
  });

  it('accepts the sample sheet and a floor of exactly the largest size', () => {
    expect(floorSheetAnchors(spec, eq, SAMPLE_JOB.floorSheets)).toHaveLength(1);
    const edge = { ...spec, baysX: [13.85], baysZ: [9.5] };
    expect(floorSheetAnchors(edge, { rooms: [], pads: [], units: [] }, [{ level: 3, codeX: 6.9, codeZ: 4.7 }])).toHaveLength(1);
  });

  it('labels a sheet with no room by its level', () => {
    const [a] = floorSheetAnchors(spec, { ...eq, rooms: [] }, [{ level: 3, codeX: 10, codeZ: 6.75 }]);
    expect(a?.label).toBe('F3, Level 3');
    expect(a?.floor).toEqual({ level: 3 });
  });
});

describe('jobProject', () => {
  it('builds the sample job as a project', () => {
    expect(project.id).toBe('plant-sample');
    expect(project.name).toBe('Plant building, sample job');
    expect(project.sample).toBe(true);
    expect(project.summary).toBe('Sample job. G+4 RCC frame, 3 × 2 bays. 6 pads and 6 planned units.');
    expect(project.anchors).toHaveLength(1);
    expect(project.anchors[0]).toEqual({
      id: 'F3',
      label: 'F3, Level 3 plant room',
      kind: 'desk',
      position: [10, 13.95, 6.75],
      yaw: 0,
      codeSize: 0.06,
      scaleDown: 50,
      floor: { level: 3, room: 'Level 3 plant room' },
      where: 'Flat on a table. Table model at 1:50.',
    });
    const ids = project.elements.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    const firstEquipment = ids.findIndex((id) => id.startsWith('PAD-') || id.startsWith('UNIT-'));
    expect(ids.slice(0, firstEquipment).every((id) => !id.startsWith('PAD-') && !id.startsWith('UNIT-'))).toBe(true);
    expect(ids.slice(firstEquipment)).toHaveLength(12);
    expect(ids.filter((id) => id.startsWith('PAD-'))).toHaveLength(6);
    expect(ids.filter((id) => id.startsWith('UNIT-'))).toHaveLength(6);
    expect(ids.slice(firstEquipment).every((id) => id.startsWith('PAD-') || id.startsWith('UNIT-'))).toBe(true);
    expect(project.equipment).toBe(SAMPLE_JOB.equipment);
    expect(project.gridX).toEqual([0, 4, 8, 12]);
    expect(project.gridZ).toEqual([0, 4.5, 9]);
  });
});
