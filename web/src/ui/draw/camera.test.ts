import { describe, expect, it } from 'vitest';
import type { CheckRun, Mark } from '../../../../shared/api';
import { demoProject } from '../../../../shared/demo';
import type { BuildingElement } from '../../../../shared/types';
import { type ViewCamera, cameraAt, projectPoint, viewCamera } from './camera';

type Vec3 = [number, number, number];
const W = 1600;
const H = 1200;
const FOC = 1248;
const r = (v: number, d: number): number => Math.round(v * 10 ** d) / 10 ** d;

function corners(e: Pick<BuildingElement, 'center' | 'size'>): Vec3[] {
  const out: Vec3[] = [];
  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) out.push([e.center[0] + (a * e.size[0]) / 2, e.center[1] + (b * e.size[1]) / 2, e.center[2] + (c * e.size[2]) / 2]);
  return out;
}

/** The mark an element makes in a picture taken by this camera. */
function markOf(camera: ViewCamera, element: BuildingElement, n: number): Mark {
  const ps = corners(element).map((p) => projectPoint(camera, p));
  const xs = ps.map((p) => p[0] / W);
  const ys = ps.map((p) => p[1] / H);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const hold = (v: number): number => Math.min(1, Math.max(0, v));
  return {
    n,
    elementId: element.id,
    hull: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]],
    box: [hold(x0), hold(y0), hold(x1), hold(y1)],
    area: 0.01,
    depth: r(Math.hypot(...element.center.map((v, i) => v - camera.eye[i]!)), 3),
  };
}

function runOf(camera: ViewCamera, marks: Mark[], source: CheckRun['source'], towards: [number, number]): Pick<CheckRun, 'width' | 'height' | 'view' | 'marks' | 'source'> {
  return {
    width: W,
    height: H,
    source,
    marks,
    view: { focalPx: FOC, atM: 19, eye: [r(camera.eye[0], 3), r(camera.eye[2], 3)], towards: [r(towards[0], 4), r(towards[1], 4)] },
  };
}

const project = demoProject();
const frame = project.elements.filter((e) => e.kind === 'column' || e.kind === 'beam');

/** A camera at `eye` looking at `target`, and the direction on plan and pitch it was made from. */
function lookAt(eye: Vec3, target: Vec3, roll: number) {
  const d = [target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]];
  const plan = Math.hypot(d[0]!, d[2]!);
  const towards: [number, number] = [d[0]! / plan, d[2]! / plan];
  const pitch = Math.atan2(d[1]!, plan);
  return { towards, camera: cameraAt(eye, towards, pitch, roll, FOC, W, H) };
}

function inFront(camera: ViewCamera, e: BuildingElement): boolean {
  return corners(e).every((p) => projectPoint(camera, p)[2] > 0.05);
}

describe('the camera of view P1', () => {
  it('finds the eye height and the pitch of a virtual view', () => {
    const { camera, towards } = lookAt([-4.5, 1.6, 21.5], [5.4, 5.0, 4.5], 0);
    const marks = frame.filter((e) => inFront(camera, e)).map((e, i) => markOf(camera, e, i + 1));
    expect(frame.filter((e) => e.kind === 'column').length).toBe(36);
    expect(frame.filter((e) => e.kind === 'beam').length).toBe(34);
    const res = viewCamera(runOf(camera, marks, 'virtual', towards), project.elements);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(Math.abs(res.camera.eye[1] - 1.6)).toBeLessThan(0.02);
    for (let i = 0; i < 3; i += 1) expect(Math.abs(res.camera.forward[i]! - camera.forward[i]!)).toBeLessThan(0.001);
    expect(res.residualPx).toBeLessThan(0.5);
  });
});

describe('a photograph with a roll', () => {
  it('works out the roll of an uploaded picture', () => {
    const { camera, towards } = lookAt([17.6, 9.3, 14.2], [5.4, 6.0, 4.2], (3 * Math.PI) / 180);
    const marks = frame.filter((e) => inFront(camera, e)).map((e, i) => markOf(camera, e, i + 1));
    const res = viewCamera(runOf(camera, marks, 'upload', towards), project.elements);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const b3 = project.elements.find((e) => e.id === 'COL-S1-B3');
    expect(b3).toBeDefined();
    const corner = corners(b3!)[0]!;
    const a = projectPoint(res.camera, corner);
    const b = projectPoint(camera, corner);
    expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(1);
  });
});

describe('what cannot be worked out', () => {
  const { camera, towards } = lookAt([-4.5, 1.6, 21.5], [5.4, 5.0, 4.5], 0);
  const marks = frame.filter((e) => inFront(camera, e)).map((e, i) => markOf(camera, e, i + 1));
  const good = runOf(camera, marks, 'virtual', towards);

  it('says no_view when the check holds no view', () => {
    const { view: _view, ...rest } = good;
    expect(viewCamera({ ...rest, marks: [...marks] }, project.elements)).toEqual({ ok: false, reason: 'no_view' });
  });

  it('says no_direction for a camera that looks straight down', () => {
    expect(viewCamera({ ...good, marks: [...marks], view: { ...good.view!, towards: [0, 0] } }, project.elements)).toEqual({ ok: false, reason: 'no_direction' });
  });

  it('says no_marks when no mark has an element or a depth', () => {
    expect(viewCamera({ ...good, marks: marks.map((m) => ({ ...m, elementId: 'NOPE' })) }, project.elements)).toEqual({ ok: false, reason: 'no_marks' });
    expect(viewCamera({ ...good, marks: marks.map(({ depth: _d, ...m }) => m) }, project.elements)).toEqual({ ok: false, reason: 'no_marks' });
  });

  it('says no_fit when the eye was not where the view says', () => {
    const wrong = { ...good, marks: [...marks], view: { ...good.view!, eye: [good.view!.eye[0] + 3, good.view!.eye[1]] as [number, number] } };
    expect(viewCamera(wrong, project.elements)).toEqual({ ok: false, reason: 'no_fit' });
  });
});

describe('projectPoint', () => {
  const c = cameraAt([0, 0, 0], [0, 1], 0, 0, FOC, W, H);
  it('puts a point on the axis in the middle of the picture', () => {
    const [u, v, z] = projectPoint(c, [0, 0, 7]);
    expect([u, v, z]).toEqual([W / 2, H / 2, 7]);
  });
  it('puts a point one metre to the right at 10 m focalPx / 10 pixels to the right', () => {
    const [u] = projectPoint(c, [c.right[0]!, c.right[1]!, 10 + c.right[2]!]);
    expect(u - W / 2).toBeCloseTo(FOC / 10, 6);
  });
});

describe('kept per check', () => {
  it('gives the same object for the same run', () => {
    const { camera, towards } = lookAt([-4.5, 1.6, 21.5], [5.4, 5.0, 4.5], 0);
    const marks = frame.filter((e) => inFront(camera, e)).map((e, i) => markOf(camera, e, i + 1));
    const run = runOf(camera, marks, 'virtual', towards);
    expect(viewCamera(run, project.elements)).toBe(viewCamera(run, project.elements));
  });
});
