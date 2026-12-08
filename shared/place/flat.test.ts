import { describe, expect, it } from 'vitest';
import { demoProject } from '../demo.js';
import { type Mat3, type V3, mul3, mulVec, rodrigues, transpose3 } from '../pose/linalg.js';
import type { Anchor } from '../types.js';
import { FLAT_TURN, cameraElevationDeg, flatCamera, flatFrame, flatSheetMatrix, modelToSheet, sheetToModel } from './flat.js';
import { jobProject } from './job.js';
import { SAMPLE_JOB } from './sample.js';

const close = (a: ArrayLike<number>, b: ArrayLike<number>, digits = 9) => {
  for (let i = 0; i < a.length; i++) expect(a[i]).toBeCloseTo(b[i] as number, digits);
};

describe('the flat sheet frame', () => {
  it('lays the present desk sheet as the live view does', () => {
    const p = demoProject();
    const d1 = p.anchors.find((a) => a.kind === 'desk');
    if (!d1) throw new Error('no desk anchor');
    const frame = flatFrame(d1, p);
    const base = modelToSheet(frame, d1.position);
    expect(base[2]).toBeCloseTo(0, 9);
    expect(base[1]).toBeGreaterThan(d1.codeSize / 2);
    const top = modelToSheet(frame, [d1.position[0], 10, d1.position[2]]);
    expect(top[2] - base[2]).toBeCloseTo(0.1, 9);
    const front = modelToSheet(frame, [d1.position[0], 0, 8.5]);
    expect(front[1]).toBeLessThan(base[1]);
    expect(front[1]).toBeGreaterThan(d1.codeSize / 2);
  });

  it('refuses an upright sheet', () => {
    const p = demoProject();
    const upright = p.anchors.find((a) => a.kind === 'upright') as Anchor;
    expect(() => flatFrame(upright, p)).toThrow(`Sheet ${upright.id} is not a flat sheet.`);
  });

  it("puts the centre of a floor sheet's code on its model point", () => {
    const project = jobProject(SAMPLE_JOB);
    const f3 = project.anchors.find((a) => a.id === 'F3') as Anchor;
    const frame = flatFrame(f3, project);
    const [px, py, pz] = f3.position;
    const cases: [V3, V3][] = [
      [[px, py, pz], [0, 0, 0]],
      [[px + 1, py, pz], [0.02, 0, 0]],
      [[px, py, pz + 1], [0, -0.02, 0]],
      [[px, py + 1, pz], [0, 0, 0.02]],
    ];
    const m = flatSheetMatrix(f3, project);
    expect(m).toHaveLength(16);
    for (const [model, sheet] of cases) {
      close(modelToSheet(frame, model), sheet);
      close(sheetToModel(frame, sheet), model);
      const byHand = [0, 1, 2].map((i) => (m[i * 4] as number) * model[0] + (m[i * 4 + 1] as number) * model[1] + (m[i * 4 + 2] as number) * model[2] + (m[i * 4 + 3] as number));
      close(byHand, sheet);
    }
    expect(m.slice(12)).toEqual([0, 0, 0, 1]);
  });

  it('takes the matrix of the present desk sheet too', () => {
    const p = demoProject();
    const d1 = p.anchors.find((a) => a.kind === 'desk') as Anchor;
    const frame = flatFrame(d1, p);
    const m = flatSheetMatrix(d1, p);
    const model: V3 = [3, 2, 5];
    const byHand = [0, 1, 2].map((i) => (m[i * 4] as number) * model[0] + (m[i * 4 + 1] as number) * model[1] + (m[i * 4 + 2] as number) * model[2] + (m[i * 4 + 3] as number));
    close(byHand, modelToSheet(frame, model));
    close(sheetToModel(frame, modelToSheet(frame, model)), model);
  });

  it('gives the camera in model metres', () => {
    const project = jobProject(SAMPLE_JOB);
    const f3 = project.anchors.find((a) => a.id === 'F3') as Anchor;
    const frames = [flatFrame(f3, project), { origin: [1, 2, 3] as V3, scale: 100, offset: [0.01, 0.07] as [number, number] }];
    for (const frame of frames) {
      // An eye 0.5 m (paper) from the code's centre, 40 degrees above the paper, in front of the code.
      const elevation = 40;
      const rad = (elevation * Math.PI) / 180;
      const eyeCode: V3 = [0, -0.5 * Math.cos(rad), 0.5 * Math.sin(rad)];
      const eyeModel = sheetToModel(frame, eyeCode);
      // The model camera: any rotation (model to camera).
      const rModel: Mat3 = mul3(rodrigues([0.3, -0.2, 0.5]), [1, 0, 0, 0, -1, 0, 0, 0, -1]);
      const tModel = mulVec(rModel, eyeModel).map((v) => -v) as V3;
      // Its pose in the code frame: R = rModel · FLAT_TURN^T, t = (rModel·origin + tModel) / scale − R·offset.
      const R = mul3(rModel, transpose3(FLAT_TURN));
      const ro = mulVec(rModel, frame.origin);
      const lifted = mulVec(R, [frame.offset[0], frame.offset[1], 0]);
      const t: V3 = [(ro[0] + tModel[0]) / frame.scale - lifted[0], (ro[1] + tModel[1]) / frame.scale - lifted[1], (ro[2] + tModel[2]) / frame.scale - lifted[2]];
      const camera = flatCamera(frame, { r: R, t }, { f: 1400, cx: 800, cy: 600 });
      close(camera.r, rModel);
      // The eye of the returned camera: minus r-transpose times t.
      const e = mulVec(transpose3(camera.r), camera.t);
      close([-e[0], -e[1], -e[2]], eyeModel);
      expect([camera.f, camera.cx, camera.cy]).toEqual([1400, 800, 600]);
      expect(cameraElevationDeg({ r: R, t })).toBeCloseTo(elevation, 9);
    }
  });

  it('reads an eye straight above the paper as 90 degrees and one on the paper as 0', () => {
    const base: Mat3 = [1, 0, 0, 0, -1, 0, 0, 0, -1];
    expect(cameraElevationDeg({ r: base, t: [0, 0, 0.5] })).toBeCloseTo(90, 9);
    // Eye at (0.5, 0, 0) in code: t = -R·C.
    expect(cameraElevationDeg({ r: base, t: mulVec(base, [-0.5, 0, 0]) })).toBeCloseTo(0, 9);
  });
});
