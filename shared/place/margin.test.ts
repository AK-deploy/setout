import { describe, expect, it } from 'vitest';
import { padById } from '../equipment.js';
import { type V3, mul3, mulVec, transpose3 } from '../pose/linalg.js';
import { type Corners, type Intrinsics, type Pose, type Pt, codeCorners, project, solvePose } from '../pose/pose.js';
import type { Anchor, Project } from '../types.js';
import { FLAT_TURN, type FlatFrame, type PlaceCamera, flatCamera, flatFrame } from './flat.js';
import { jobProject } from './job.js';
import {
  ASSUMED_CORNER_NOISE,
  ASSUMED_FOCAL_DOUBT,
  MIN_HEIGHT_DOUBT_M,
  PLACE_SIGMAS,
  UNREFINED_CORNER_NOISE,
  angleTerm,
  focalShift,
  heightDoubt,
  nudgedPoses,
  placeMargin,
  spotSpread,
  targetHeight,
} from './margin.js';
import type { PoseEvidence } from './place.js';
import { aimRay, hitLevel } from './ray.js';
import { SAMPLE_JOB } from './sample.js';

const project3: Project = jobProject(SAMPLE_JOB);
const f3 = project3.anchors.find((a) => a.id === 'F3') as Anchor;
const equipment = project3.equipment!;
const frame: FlatFrame = flatFrame(f3, project3);
const FLOOR = project3.levels[3] as number;
const W = 1600;
const H = 1200;
const K: Intrinsics = { f: 0.78 * W, cx: W / 2, cy: H / 2 };
const CENTRE: Pt = [W / 2, H / 2];
const CODE = f3.codeSize;

/** A level camera in model metres at `eye` looking at `target`, y up. */
function lookAt(eye: V3, target: V3): PlaceCamera {
  const fwd: V3 = [target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]];
  const fl = Math.hypot(...fwd);
  const z: V3 = [fwd[0] / fl, fwd[1] / fl, fwd[2] / fl];
  const xl = Math.hypot(z[2], z[0]);
  const x: V3 = [-z[2] / xl, 0, z[0] / xl];
  const y: V3 = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  const t: V3 = [-(x[0] * eye[0] + x[1] * eye[1] + x[2] * eye[2]), -(y[0] * eye[0] + y[1] * eye[1] + y[2] * eye[2]), -(z[0] * eye[0] + z[1] * eye[1] + z[2] * eye[2])];
  return { r: [...x, ...y, ...z], t, f: K.f, cx: K.cx, cy: K.cy };
}

/** The pose (code to camera, metres on the paper) that `flatCamera` turns into this model camera. */
function poseOf(camera: PlaceCamera): Pose {
  const r = mul3(camera.r, transpose3(FLAT_TURN));
  const ro = mulVec(camera.r, frame.origin);
  const s = frame.scale;
  return { r, t: [(camera.t[0] + ro[0]) / s - 0, (camera.t[1] + ro[1]) / s, (camera.t[2] + ro[2]) / s] };
}

function seeded(seed: number): { uniform: () => number; gauss: () => number } {
  let s = seed >>> 0;
  const uniform = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  const gauss = () => Math.sqrt(-2 * Math.log(Math.max(uniform(), 1e-12))) * Math.cos(2 * Math.PI * uniform());
  return { uniform, gauss };
}

/** A camera `dist` model metres from `target`, `elevation` degrees up, on the side given by an azimuth. */
function cameraAt(target: V3, dist: number, elevation: number, azimuth: number): PlaceCamera {
  const a = (elevation * Math.PI) / 180;
  return lookAt([target[0] + dist * Math.cos(a) * Math.cos(azimuth), target[1] + dist * Math.sin(a), target[2] + dist * Math.cos(a) * Math.sin(azimuth)], target);
}

const exactCorners = (camera: PlaceCamera): Corners => codeCorners(CODE).map((p) => project(poseOf(camera), K, p)) as Corners;

function evidence(camera: PlaceCamera, over: Partial<PoseEvidence> = {}): PoseEvidence {
  return { pose: poseOf(camera), k: K, corners: exactCorners(camera), cornersRefined: true, focalSource: 'exif', ...over };
}

describe('the pose made from a model camera', () => {
  it('is the pose that flatCamera turns back into the camera', () => {
    const camera = cameraAt([5, FLOOR, 4], 30, 50, 0.7);
    const back = flatCamera(frame, poseOf(camera), K);
    camera.r.forEach((v, i) => expect(back.r[i]).toBeCloseTo(v, 9));
    camera.t.forEach((v, i) => expect(back.t[i]).toBeCloseTo(v, 9));
  });
});

describe('the margin of a place', () => {
  it('predicts the spot’s spread from the photo in hand', () => {
    const { uniform, gauss } = seeded(8122026);
    let counted = 0;
    let within = 0;
    for (let i = 0; i < 300; i++) {
      // The aim point is on the floor of the table model, 0.1 to 0.21 m (table) from the code.
      const away = (0.1 + uniform() * 0.11) * 50;
      const turn = uniform() * 2 * Math.PI;
      const target: V3 = [f3.position[0] + away * Math.cos(turn), FLOOR, f3.position[2] + away * Math.sin(turn)];
      const truth = cameraAt(target, 0.6 * 50, 35 + uniform() * 30, uniform() * 2 * Math.PI);
      const exact = exactCorners(truth);
      const inFrame = exact.every((p) => p[0] > 0 && p[0] < W && p[1] > 0 && p[1] < H);
      if (!inFrame) continue;
      const noisy = exact.map(([u, v]) => [u + gauss() * ASSUMED_CORNER_NOISE, v + gauss() * ASSUMED_CORNER_NOISE]) as Corners;
      const solved = solvePose(noisy, K, CODE);
      if (!solved) continue;
      const e: PoseEvidence = { pose: solved.pose, k: K, corners: noisy, cornersRefined: true, focalSource: 'exif' };
      const spot = hitLevel(aimRay(flatCamera(frame, solved.pose, K), CENTRE), FLOOR);
      const real = hitLevel(aimRay(truth, CENTRE), FLOOR);
      const spread = spotSpread(frame, e, CODE, CENTRE, FLOOR);
      if (!spot || !real || spread === undefined) continue;
      counted++;
      if (Math.hypot(spot.x - real.x, spot.z - real.z) / spread < PLACE_SIGMAS) within++;
    }
    expect(counted).toBeGreaterThan(250);
    expect(within / counted).toBeGreaterThanOrEqual(0.97);
  });

  it('widens with the decoder’s own corners', () => {
    const camera = cameraAt([8, FLOOR, 5], 30, 50, 0.3);
    const refined = spotSpread(frame, evidence(camera), CODE, CENTRE, FLOOR) as number;
    const raw = spotSpread(frame, evidence(camera, { cornersRefined: false }), CODE, CENTRE, FLOOR) as number;
    expect(refined).toBeGreaterThan(0);
    expect(Math.abs(raw / refined / (UNREFINED_CORNER_NOISE / ASSUMED_CORNER_NOISE) - 1)).toBeLessThan(0.1);
  });

  it('says nothing when the ray does not meet the level', () => {
    const camera = cameraAt([8, FLOOR, 5], 30, 50, 0.3);
    expect(spotSpread(frame, evidence(camera), CODE, CENTRE, FLOOR + 1000)).toBeUndefined();
    expect(focalShift(frame, evidence(camera, { focalSource: 'default' }), CODE, CENTRE, FLOOR + 1000)).toBeUndefined();
  });

  it('moves each corner coordinate in turn, corner by corner, x then y', () => {
    const camera = cameraAt([8, FLOOR, 5], 30, 50, 0.3);
    const e = evidence(camera);
    const poses = nudgedPoses(e.pose, K, e.corners, CODE, 0.15);
    expect(poses).toHaveLength(8);
    // Moving the same corner in x and in y gives two different poses; the exact pose is not among them.
    expect(poses[0]).not.toEqual(poses[1]);
    for (const p of poses) expect(p.t.some((v, i) => Math.abs(v - e.pose.t[i]!) > 1e-9)).toBe(true);
  });

  it('adds a focal part only when the focal length was assumed', () => {
    // A target 200 mm from the code on the table: 10 m in the room.
    const camera = cameraAt([f3.position[0] - 10, FLOOR, f3.position[2]], 30, 50, 0.8);
    const shift = (focalSource: PoseEvidence['focalSource']) => focalShift(frame, evidence(camera, { focalSource }), CODE, CENTRE, FLOOR) as number;
    expect(shift('exif')).toBe(0);
    expect(shift('caller')).toBe(0);
    expect(shift('default')).toBeGreaterThan(0.05);

    const ray = aimRay(camera, CENTRE);
    const parts = (focalSource: PoseEvidence['focalSource']) => {
      const e = evidence(camera, { focalSource });
      return placeMargin({
        spread: spotSpread(frame, e, CODE, CENTRE, FLOOR) as number,
        angle: angleTerm(0.4, ray),
        focal: shift(focalSource),
        elevationDeg: 50,
        focalSource,
        cornerNoisePx: ASSUMED_CORNER_NOISE,
        scaleDown: 50,
      });
    };
    expect(parts('exif').focal).toBe(0);
    expect(parts('exif').focalSource).toBe('exif');
    expect(parts('default').focal).toBeGreaterThan(0.05);
    expect(parts('default').focalSource).toBe('default');
    expect(parts('default').m).toBeGreaterThan(parts('exif').m);
  });

  it('widens as the view flattens', () => {
    const at = (deg: number) => aimRay(cameraAt([5, FLOOR, 5], 30, deg, 0.4), CENTRE);
    expect(angleTerm(0.4, at(45))).toBeCloseTo(0.4, 2);
    expect(angleTerm(0.4, at(60))).toBeCloseTo(0.23, 2);
    expect(angleTerm(0.4, at(30))).toBeCloseTo(0.69, 2);
  });

  it('takes the height of the unit planned on the pad, and says how wrong it may be', () => {
    const p1 = padById(equipment, 'P-1')!;
    const p3 = padById(equipment, 'P-3')!;
    const p4 = padById(equipment, 'P-4')!;
    expect(heightDoubt(equipment, p1)).toBeCloseTo(0.4, 9);
    expect(heightDoubt(equipment, p3)).toBeCloseTo(0.6, 9);
    expect(heightDoubt(equipment, p4)).toBeCloseTo(0.6, 9);
    // On a table a pad is print: its height is 0.
    expect(targetHeight(equipment, p1, 'unit', true)).toBeCloseTo(2.0, 9);
    expect(targetHeight(equipment, p1, 'pad', true)).toBe(0);
    // In a building the pad stands 0.15 m up.
    expect(targetHeight(equipment, p1, 'unit', false)).toBeCloseTo(2.15, 9);
    expect(targetHeight(equipment, p1, 'pad', false)).toBeCloseTo(0.15, 9);
  });

  it('uses the middle of the job’s units where no unit is planned, and 0 where the job has none', () => {
    // CH-02's pad P-2 is on another level; a pad with no unit planned on it has none to take the height of.
    const bare = { ...equipment, pads: [...equipment.pads, { id: 'P-8', level: 3, x: 1, z: 1, sizeX: 1, sizeZ: 1, height: 0.1 }] };
    const p8 = padById(bare, 'P-8')!;
    expect(targetHeight(bare, p8, 'unit', true)).toBeCloseTo(2.1, 9);
    expect(heightDoubt(bare, p8)).toBeCloseTo(0.3, 9);
    expect(targetHeight(bare, undefined, 'unit', true)).toBeCloseTo(2.1, 9);
    expect(targetHeight(bare, undefined, 'unit', false)).toBeCloseTo(2.1, 9);
    const none = { ...bare, units: [] };
    expect(targetHeight(none, undefined, 'unit', true)).toBe(0);
    expect(heightDoubt(none, undefined)).toBe(MIN_HEIGHT_DOUBT_M);
  });

  it('adds the three parts and carries them with the margin', () => {
    const m = placeMargin({ spread: 0.04, angle: 0.34, focal: 0.05, elevationDeg: 50.04, focalSource: 'default', cornerNoisePx: 0.15, scaleDown: 50 });
    expect(m.pose).toBeCloseTo(PLACE_SIGMAS * 0.04, 9);
    expect(m.m).toBe(0.49);
    expect(m.onSheetMm).toBe(9.8);
    expect(m).toMatchObject({ angle: 0.34, focal: 0.05, elevationDeg: 50, focalSource: 'default', cornerNoisePx: 0.15 });
  });

  it('keeps the chosen constants where they were chosen', () => {
    expect(PLACE_SIGMAS).toBe(2.5);
    expect(ASSUMED_FOCAL_DOUBT).toBe(0.08);
    expect(MIN_HEIGHT_DOUBT_M).toBe(0.2);
    expect(ASSUMED_CORNER_NOISE).toBe(0.15);
    expect(UNREFINED_CORNER_NOISE).toBe(0.7);
  });
});
