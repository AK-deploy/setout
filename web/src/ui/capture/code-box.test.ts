import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { jobProject } from '../../../../shared/place/job';
import { SAMPLE_JOB } from '../../../../shared/place/sample';
import type { Anchor } from '../../../../shared/types';
import { codeBoxInView, codeCornersInModel } from './codeBox';

function square(side: number): THREE.Vector3[] {
  const h = side / 2;
  return [new THREE.Vector3(-h, h, 0), new THREE.Vector3(h, h, 0), new THREE.Vector3(h, -h, 0), new THREE.Vector3(-h, -h, 0)];
}

function camera(): THREE.PerspectiveCamera {
  const c = new THREE.PerspectiveCamera(60, 1, 0.01, 100);
  c.position.set(0, 0, 1);
  c.lookAt(0, 0, 0);
  c.updateMatrixWorld(true);
  return c;
}

const view = { width: 600, height: 600 };

describe('the code box in the view', () => {
  it('stands on the code, centred, about 83 px before the growth', () => {
    const box = codeBoxInView(camera(), square(0.16), view, view);
    expect(box).toBeDefined();
    const [l, t, r, b] = box as [number, number, number, number];
    expect((l + r) / 2).toBeCloseTo(300, 3);
    expect((t + b) / 2).toBeCloseTo(300, 3);
    expect(Math.abs(r - l - 12 - 83)).toBeLessThan(2);
    expect(Math.abs(b - t - 12 - 83)).toBeLessThan(2);
  });

  it('is undefined when the camera looks away', () => {
    const c = camera();
    c.lookAt(0, 0, 2);
    c.updateMatrixWorld(true);
    expect(codeBoxInView(c, square(0.16), view, view)).toBeUndefined();
  });

  it('is undefined when the stage has no size', () => {
    expect(codeBoxInView(camera(), square(0.16), view, { width: 0, height: 600 })).toBeUndefined();
  });

  it("puts the code's corners in the model, on the floor of level 3", () => {
    const project = jobProject(SAMPLE_JOB);
    const f3 = project.anchors.find((a) => a.id === 'F3') as Anchor;
    const pts = codeCornersInModel(f3, project);
    expect(pts).toHaveLength(4);
    const side = f3.codeSize * f3.scaleDown;
    expect(side).toBeCloseTo(3, 3);
    for (let i = 0; i < 4; i++) {
      const d = pts[i]!.distanceTo(pts[(i + 1) % 4]!);
      expect(Math.abs(d - side)).toBeLessThan(0.001);
    }
    const level = project.levels[f3.floor?.level ?? 3] as number;
    for (const p of pts) expect(Math.abs(p.y - level)).toBeLessThan(0.001);
  });
});
