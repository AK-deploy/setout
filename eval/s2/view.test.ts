import { describe, expect, it } from 'vitest';
import { projectPoint } from '../../server/render/raster.js';
import { padRect, signedInside } from '../../shared/equipment.js';
import {
  FRAME_BORDER,
  S2_FOCAL35,
  S2_SIZE,
  type S2Box,
  type S2View,
  anchor,
  boxes,
  cameraOf,
  codeInView,
  floor,
  floorY,
  footprint,
  insideFloor,
  overlapsCode,
  pads,
  project,
  seeded,
} from './view.js';

const view = (over: Partial<S2View> = {}): S2View => ({ onTableM: 0.5, elevationDeg: 50, azimuthDeg: 0, rollDeg: 0, ...S2_SIZE, focal35: S2_FOCAL35, ...over });

function boxOnPad(label: string, padId: string): S2Box {
  const t = boxes.find((b) => b.label === label);
  const p = pads.find((x) => x.id === padId);
  if (!t || !p) throw new Error(`${label} or ${padId} is missing from the sample job`);
  return { label, size: t.size, x: p.x, z: p.z, alongZ: p.sizeZ > p.sizeX };
}

describe('the random source', () => {
  it('repeats', () => {
    const first = (seed: number) => {
      const r = seeded(seed);
      return [r(), r(), r(), r(), r()];
    };
    expect(first(7)).toEqual(first(7));
    for (const v of first(7)) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
    expect(first(8)).not.toEqual(first(7));
  });
});

describe('the camera', () => {
  it('looks at the top of the box', () => {
    const box = boxOnPad('CH-01', 'P-1');
    const v = view();
    const at = projectPoint(cameraOf(box, v), [box.x, floorY + box.size[2], box.z]);
    expect(at).toBeDefined();
    expect(Math.abs((at?.[0] ?? 0) - v.width / 2)).toBeLessThan(0.5);
    expect(Math.abs((at?.[1] ?? 0) - v.height / 2)).toBeLessThan(0.5);
  });
});

describe('the code in view', () => {
  // A 2.4 m box sits just on the camera's side of the code, so that seen from high Z it stands between the camera and the code.
  const g = boxes.find((b) => b.label === 'G-01');
  const tall: S2Box = { label: 'G-01', size: g?.size ?? [5.1, 2.2, 2.4], x: anchor.position[0], z: anchor.position[2] + 1.6 + 1.1 + 0.2, alongZ: false };

  it('is hidden from behind a box and in view from the opposite side', () => {
    expect(tall.size[2]).toBe(2.4);
    const behind = cameraOf(tall, view({ elevationDeg: 35, azimuthDeg: 0 }));
    // The frame alone does not hide the code: the box does.
    for (const p of [anchor.position]) {
      const at = projectPoint(behind, [p[0], floorY, p[2]]);
      expect(at).toBeDefined();
      expect(at?.[0] ?? 0).toBeGreaterThan(behind.width * FRAME_BORDER);
      expect(at?.[0] ?? 0).toBeLessThan(behind.width * (1 - FRAME_BORDER));
      expect(at?.[1] ?? 0).toBeGreaterThan(behind.height * FRAME_BORDER);
      expect(at?.[1] ?? 0).toBeLessThan(behind.height * (1 - FRAME_BORDER));
    }
    expect(codeInView(behind, tall)).toBe(false);
    expect(codeInView(cameraOf(tall, view({ elevationDeg: 35, azimuthDeg: 180 })), tall)).toBe(true);
  });

  it('is out of view when the camera is so close that a corner of the code leaves the frame', () => {
    const box = boxOnPad('AH-01', 'P-4');
    expect(codeInView(cameraOf(box, view({ azimuthDeg: 180 })), box)).toBe(true);
    expect(codeInView(cameraOf(box, view({ onTableM: 0.05, azimuthDeg: 180 })), box)).toBe(false);
  });
});

describe('the footprint, the floor and the code square', () => {
  it('knows them', () => {
    expect(footprint({ size: [4.5, 1.5, 2], alongZ: false })).toEqual([4.5, 1.5]);
    expect(footprint({ size: [4.5, 1.5, 2], alongZ: true })).toEqual([1.5, 4.5]);
    const near: S2Box = { label: 'x', size: [4.5, 1.5, 2], x: 0.5, z: 4.5, alongZ: false };
    expect(insideFloor(near, 0.1)).toBe(false);
    expect(insideFloor({ ...near, x: 6 }, 0.1)).toBe(true);
    const onCode: S2Box = { label: 'x', size: [4.5, 1.5, 2], x: anchor.position[0], z: anchor.position[2], alongZ: false };
    expect(overlapsCode(onCode)).toBe(true);
    expect(overlapsCode(boxOnPad('CH-01', 'P-1'))).toBe(false);
  });
});

describe('the room', () => {
  it('is read from the sample job', () => {
    expect(pads.map((p) => p.id)).toEqual(['P-1', 'P-3', 'P-4']);
    expect(boxes).toHaveLength(7);
    expect([floor.x, floor.z]).toEqual([12, 9]);
    expect(project.id).toBe('plant-sample');
    // signedInside is positive inside a pad: the centre of each pad is inside it.
    for (const p of pads) expect(signedInside(padRect(p), p.x, p.z)).toBeGreaterThan(0);
  });
});
