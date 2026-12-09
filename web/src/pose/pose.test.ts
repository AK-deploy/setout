import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { demoProject } from '../../../shared/demo';
import { jobProject } from '../../../shared/place/job';
import { SAMPLE_JOB } from '../../../shared/place/sample';
import { spotOnSheetMm } from '../../../shared/place/sheet';
import { anchorMatrix, cameraFromPose, poseFromCamera, sensorQuaternion } from './arCamera';
import { focalPx } from '../check/view';
import { FUSION, Fusion } from './fusion';
import { type Mat3, type V3, det3, mul3, nearestRotation, rodrigues, rotationAngle, solve, transpose3 } from '../../../shared/pose/linalg';
import { OneEuro } from './oneEuro';
import { type Corners, type Intrinsics, type Pose, codeCorners, focalFromCorners, homography, intrinsicsFromFov, median, poseFromHomography, project, reprojectionError, solvePose } from '../../../shared/pose/pose';

const K: Intrinsics = intrinsicsFromFov(1280, 720, 65);
const SIZE = 0.16;

/** A camera looking at the code from `distance` metres, turned and tilted by the given angles. */
function view(distance: number, yawDeg: number, pitchDeg: number, rollDeg = 0, shift: V3 = [0, 0, 0]): Pose {
  const rad = Math.PI / 180;
  // Code y is up and camera y is down, so a square-on view is a half turn about x.
  const base: Mat3 = [1, 0, 0, 0, -1, 0, 0, 0, -1];
  const r = mul3(rodrigues([0, 0, rollDeg * rad]), mul3(rodrigues([pitchDeg * rad, 0, 0]), mul3(rodrigues([0, yawDeg * rad, 0]), base)));
  return { r, t: [shift[0], shift[1], distance + shift[2]] };
}

function see(pose: Pose, noise = 0, seed = 1): Corners {
  let s = seed;
  const rand = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296 - 0.5;
  };
  return codeCorners(SIZE).map((p) => {
    const [u, v] = project(pose, K, p);
    return [u + rand() * 2 * noise, v + rand() * 2 * noise];
  }) as Corners;
}

describe('linear algebra', () => {
  it('solves a small system', () => {
    const x = solve(
      [
        [2, 1, -1],
        [-3, -1, 2],
        [-2, 1, 2],
      ],
      [8, -11, -3],
    );
    expect(x?.map((v) => Math.round(v * 1e6) / 1e6)).toEqual([2, 3, -1]);
    expect(solve([[1, 2], [2, 4]], [1, 2])).toBeUndefined();
  });

  it('finds the nearest rotation to a disturbed one', () => {
    const r = rodrigues([0.3, -0.5, 0.2]);
    const noisy = r.map((v, i) => v + (i % 2 ? 0.02 : -0.015)) as Mat3;
    const fixed = nearestRotation(noisy);
    expect(det3(fixed)).toBeCloseTo(1, 6);
    const shouldBeI = mul3(fixed, transpose3(fixed));
    [1, 0, 0, 0, 1, 0, 0, 0, 1].forEach((v, i) => expect(shouldBeI[i]).toBeCloseTo(v, 6));
    expect(rotationAngle(r, fixed)).toBeLessThan(0.05);
  });
});

describe('homography', () => {
  it('maps the four points it was made from', () => {
    const from: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]];
    const to: [number, number][] = [[10, 12], [110, 20], [105, 130], [5, 100]];
    const h = homography(from, to);
    expect(h).toBeDefined();
    from.forEach(([x, y], i) => {
      const w = (h?.[6] ?? 0) * x + (h?.[7] ?? 0) * y + 1;
      expect((((h?.[0] ?? 0) * x + (h?.[1] ?? 0) * y + (h?.[2] ?? 0)) / w)).toBeCloseTo(to[i]?.[0] ?? 0, 6);
      expect((((h?.[3] ?? 0) * x + (h?.[4] ?? 0) * y + (h?.[5] ?? 0)) / w)).toBeCloseTo(to[i]?.[1] ?? 0, 6);
    });
  });

  it('refuses degenerate points', () => {
    const line: [number, number][] = [[0, 0], [1, 1], [2, 2], [3, 3]];
    expect(homography(line, line)).toBeUndefined();
  });
});

describe('pose from the code’s corners', () => {
  const cases: [number, number, number, number][] = [
    [0.6, 0, 0, 0],
    [1.2, 25, -10, 5],
    [2.0, -35, 15, -8],
    [3.0, 40, 20, 3],
    [0.8, -50, -25, 12],
  ];

  it('recovers the exact pose from exact corners', () => {
    for (const [d, yaw, pitch, roll] of cases) {
      const truth = view(d, yaw, pitch, roll, [0.05, -0.03, 0]);
      const solved = solvePose(see(truth), K, SIZE);
      expect(solved, `${d} m`).toBeDefined();
      expect(solved?.error ?? 1).toBeLessThan(1e-3);
      expect(rotationAngle(truth.r, solved?.pose.r ?? truth.r)).toBeLessThan(1e-4);
      truth.t.forEach((v, i) => expect(solved?.pose.t[i]).toBeCloseTo(v, 4));
    }
  });

  it('gives a right-handed rotation with the code in front of the camera', () => {
    const first = poseFromHomography(see(view(1.5, 30, 10)), K, SIZE);
    expect(det3(first?.r ?? [0, 0, 0, 0, 0, 0, 0, 0, 0])).toBeCloseTo(1, 6);
    expect(first?.t[2]).toBeGreaterThan(0);
  });

  it('stays close under half a pixel of corner noise at arm’s length', () => {
    const truth = view(0.7, 30, -15, 4);
    const errors: number[] = [];
    const angles: number[] = [];
    for (let seed = 1; seed <= 40; seed++) {
      const solved = solvePose(see(truth, 0.5, seed), K, SIZE, truth);
      if (!solved) continue;
      errors.push(Math.hypot(solved.pose.t[0] - truth.t[0], solved.pose.t[1] - truth.t[1], solved.pose.t[2] - truth.t[2]));
      angles.push((rotationAngle(truth.r, solved.pose.r) * 180) / Math.PI);
    }
    expect(errors).toHaveLength(40);
    expect(median(errors) ?? 1).toBeLessThan(0.01);
    expect(median(angles) ?? 90).toBeLessThan(2.5);
  });

  it('keeps to the last frame’s answer rather than flipping to the mirror tilt', () => {
    // Far away and nearly square-on, two tilts explain the corners almost equally.
    const truth = view(3.2, 12, 6);
    let flips = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const solved = solvePose(see(truth, 0.4, seed), K, SIZE, truth);
      if (solved && rotationAngle(truth.r, solved.pose.r) > (15 * Math.PI) / 180) flips++;
    }
    expect(flips).toBeLessThanOrEqual(3);
  });

  it('reports a large error when the corners are not a square', () => {
    const corners = see(view(1, 0, 0));
    corners[2] = [corners[2][0] + 60, corners[2][1] - 45];
    const solved = solvePose(corners, K, SIZE);
    expect(solved?.error ?? 0).toBeGreaterThan(3);
  });

  it('scores a pose by how far it puts the corners from where they are', () => {
    const truth = view(1, 20, 10);
    expect(reprojectionError(truth, K, see(truth), SIZE)).toBeCloseTo(0, 6);
    const moved: Pose = { r: truth.r, t: [truth.t[0] + 0.01, truth.t[1], truth.t[2]] };
    expect(reprojectionError(moved, K, see(truth), SIZE)).toBeCloseTo((K.f * 0.01) / 1, 0);
  });
});

describe('focal length from tilted views', () => {
  it('recovers the focal length within 2% from a spread of tilted views', () => {
    const estimates: number[] = [];
    let seed = 1;
    for (const yaw of [-45, -30, 30, 45]) {
      for (const pitch of [-30, -15, 15, 30]) {
        const f = focalFromCorners(see(view(0.5, yaw, pitch, 5, [0.03, 0.02, 0]), 0.3, seed++), 1280, 720);
        if (f) estimates.push(f);
      }
    }
    expect(estimates.length).toBeGreaterThan(8);
    expect(Math.abs((median(estimates) ?? 0) - K.f) / K.f).toBeLessThan(0.02);
  });

  it('declines a square-on view, which says nothing about focal length', () => {
    expect(focalFromCorners(see(view(1.5, 0.5, 0.3)), 1280, 720)).toBeUndefined();
  });
});

describe('One Euro filter', () => {
  it('passes the first sample through and smooths jitter on a still value', () => {
    const f = new OneEuro(1, 0.02);
    expect(f.filter(5, 0)).toBe(5);
    let out = 5;
    let spread = 0;
    for (let i = 1; i <= 120; i++) {
      out = f.filter(5 + (i % 2 ? 0.2 : -0.2), i / 60);
      if (i > 60) spread = Math.max(spread, Math.abs(out - 5));
    }
    expect(spread).toBeLessThan(0.05);
  });

  it('follows a fast move without much lag', () => {
    const f = new OneEuro(1, 0.6);
    let out = 0;
    for (let i = 0; i <= 30; i++) out = f.filter(i * 0.1, i / 60);
    expect(out).toBeGreaterThan(2.6);
  });
});

describe('camera in the code’s frame', () => {
  it('puts a square-on camera on the code’s z axis, looking back at it', () => {
    const { position, quaternion } = cameraFromPose(view(2, 0, 0));
    expect(position.toArray().map((v) => Math.round(v * 1e6) / 1e6)).toEqual([0, 0, 2]);
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(quaternion);
    expect(forward.z).toBeCloseTo(-1, 6);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(quaternion);
    expect(up.y).toBeCloseTo(1, 6);
  });

  it('places the model so an upright sheet’s centre is the code origin, facing out', () => {
    const p = demoProject();
    const a = p.anchors[0];
    if (!a) throw new Error('no anchor');
    const m = anchorMatrix(a, p);
    const centre = new THREE.Vector3(...a.position).applyMatrix4(m);
    expect(centre.length()).toBeLessThan(1e-9);
    // The sheet faces the person: they are straight out along the code's +z axis.
    const eye = new THREE.Vector3(a.stand?.eye[0], a.position[1], a.stand?.eye[2]).applyMatrix4(m);
    expect(eye.x).toBeCloseTo(0, 6);
    expect(eye.z).toBeCloseTo(Math.hypot(1.5, 0.6), 6);
    const above = new THREE.Vector3(a.position[0], a.position[1] + 1, a.position[2]).applyMatrix4(m);
    expect(above.y).toBeCloseTo(1, 6);
  });

  it('stands the 1:100 model upright on a desk sheet, behind the code', () => {
    const p = demoProject();
    const d1 = p.anchors.find((a) => a.kind === 'desk');
    if (!d1) throw new Error('no desk anchor');
    const m = anchorMatrix(d1, p);
    const base = new THREE.Vector3(...d1.position).applyMatrix4(m);
    const top = new THREE.Vector3(d1.position[0], 10, d1.position[2]).applyMatrix4(m);
    expect(top.z - base.z).toBeCloseTo(0.1, 6);
    expect(base.z).toBeCloseTo(0, 6);
    expect(base.y).toBeGreaterThan(d1.codeSize / 2);
    const front = new THREE.Vector3(d1.position[0], 0, 8.5).applyMatrix4(m);
    expect(front.y).toBeLessThan(base.y);
    expect(front.y).toBeGreaterThan(d1.codeSize / 2);
  });

  it('poseFromCamera gives back the pose a camera was built from', () => {
    const pose = view(2.3, 20, -12, 5, [0.1, -0.05, 0.2]);
    const { position, quaternion } = cameraFromPose(pose);
    const camera = new THREE.PerspectiveCamera(60, 4 / 3, 0.1, 100);
    camera.position.copy(position);
    camera.quaternion.copy(quaternion);
    camera.updateMatrixWorld();
    const back = poseFromCamera(camera, new THREE.Matrix4());
    pose.r.forEach((v, i) => expect(Math.abs(back.r[i] as number - v)).toBeLessThan(1e-6));
    pose.t.forEach((v, i) => expect(Math.abs(back.t[i] as number - v)).toBeLessThan(1e-6));
  });

  it('poseFromCamera with an upright sheet projects a model point where the camera does', () => {
    const p = demoProject();
    const a = p.anchors.find((x) => x.kind === 'upright' && x.stand);
    if (!a?.stand) throw new Error('no upright anchor with a stand');
    const width = 1600;
    const height = 1200;
    const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 500);
    camera.position.fromArray(a.stand.eye);
    camera.lookAt(new THREE.Vector3(...a.stand.target));
    camera.updateMatrixWorld();
    const modelToCode = anchorMatrix(a, p);
    const pose = poseFromCamera(camera, modelToCode);
    const k: Intrinsics = { f: focalPx(camera.fov, height), cx: width / 2, cy: height / 2 };
    const model = new THREE.Vector3(a.position[0] + 3, a.position[1] + 4, a.position[2] - 12);
    const inCode = model.clone().applyMatrix4(modelToCode);
    const [u, v] = project(pose, k, [inCode.x, inCode.y, inCode.z]);
    const ndc = model.clone().applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
    expect(Math.abs(u - ((ndc.x + 1) / 2) * width)).toBeLessThan(0.001);
    expect(Math.abs(v - ((1 - ndc.y) / 2) * height)).toBeLessThan(0.001);
  });

  it('a floor sheet is laid out as it is printed', () => {
    const p = jobProject(SAMPLE_JOB);
    const f3 = p.anchors.find((a) => a.id === 'F3');
    if (!f3) throw new Error('no F3');
    const m = anchorMatrix(f3, p);
    const floor = f3.position[1];
    // The centre of pad P-1 at floor level lands in the code's plane, where the printed page puts it.
    const [xmm, ymm] = spotOnSheetMm(f3, 3.45, 5.85);
    const onPaper = new THREE.Vector3(3.45, floor, 5.85).applyMatrix4(m);
    expect(onPaper.z).toBeCloseTo(0, 9);
    expect(onPaper.x).toBeCloseTo(xmm / 1000 - f3.codeSize / 2, 9);
    expect(onPaper.y).toBeCloseTo(-(ymm / 1000 - f3.codeSize / 2), 9);
    expect(onPaper.x).toBeCloseTo(-0.131, 9);
    expect(onPaper.y).toBeCloseTo(0.018, 9);
    // A point 2 m above the floor stands 0.04 m out of the paper.
    const up = new THREE.Vector3(3.45, floor + 2, 5.85).applyMatrix4(m);
    expect(up.z).toBeCloseTo(0.04, 9);
  });
});

describe('sensor fusion', () => {
  const up = new THREE.Vector3(0, 1, 0);
  // The sensors' world is the code's frame turned 40° about the vertical: unknown to the fusion.
  const worldInCode = new THREE.Quaternion().setFromAxisAngle(up, (40 * Math.PI) / 180);
  const cameraAt = (yawDeg: number) => new THREE.Quaternion().setFromAxisAngle(up, (yawDeg * Math.PI) / 180);
  const sensorFor = (cameraInCode: THREE.Quaternion) => worldInCode.clone().invert().multiply(cameraInCode);

  it('reproduces the code’s pose while the code is in view', () => {
    const fusion = new Fusion(up);
    const q = cameraAt(10);
    const out = fusion.see({ position: new THREE.Vector3(0, 0, 2), quaternion: q }, sensorFor(q), 0);
    expect(out.state).toBe('locked');
    expect(out.quaternion.angleTo(q)).toBeLessThan(1e-6);
    expect(out.position.z).toBeCloseTo(2);
  });

  it('averages out tilt noise from the code and levels against gravity', () => {
    const fusion = new Fusion(up);
    const truth = cameraAt(0);
    let out;
    for (let i = 0; i < 60; i++) {
      const wobble = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), ((i % 2 ? 4 : -3) * Math.PI) / 180);
      out = fusion.see({ position: new THREE.Vector3(0, 0, 2), quaternion: wobble.multiply(truth) }, sensorFor(truth), i / 30);
    }
    expect(((out?.quaternion.angleTo(truth) ?? 1) * 180) / Math.PI).toBeLessThan(0.2);
  });

  it('carries the pose on the sensors when the code leaves the view, then lets go', () => {
    const fusion = new Fusion(up);
    const q0 = cameraAt(0);
    for (let i = 0; i < 10; i++) fusion.see({ position: new THREE.Vector3(0.1, 0, 2), quaternion: q0 }, sensorFor(q0), i / 30);
    const turned = cameraAt(70);
    const held = fusion.hold(sensorFor(turned), 5);
    expect(held?.state).toBe('held');
    expect(held?.quaternion.angleTo(turned)).toBeLessThan(1e-6);
    expect(held?.position.x).toBeCloseTo(0.1, 3);
    expect(fusion.hold(sensorFor(turned), FUSION.holdSeconds + 2)).toBeUndefined();
    expect(fusion.hold(undefined, 1)).toBeUndefined();
  });

  it('ignores a flipped pose once it has a steady estimate', () => {
    const fusion = new Fusion(up);
    const q = cameraAt(0);
    for (let i = 0; i < 20; i++) fusion.see({ position: new THREE.Vector3(0, 0, 2), quaternion: q }, sensorFor(q), i / 30);
    const flipped = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (50 * Math.PI) / 180).multiply(q);
    const out = fusion.see({ position: new THREE.Vector3(0, 0, 2), quaternion: flipped }, sensorFor(q), 1);
    expect(out.quaternion.angleTo(q)).toBeLessThan(1e-6);
  });

  it('falls back to the code’s own pose when there are no sensors', () => {
    const fusion = new Fusion(up);
    const q = cameraAt(15);
    const out = fusion.see({ position: new THREE.Vector3(0, 0, 1), quaternion: q }, undefined, 0);
    expect(out.quaternion.angleTo(q)).toBeLessThan(1e-9);
    expect(fusion.hold(undefined, 0.1)).toBeUndefined();
  });

  it('reads a phone held upright in portrait as a camera looking at the horizon', () => {
    const q = sensorQuaternion(0, 90, 0, 0);
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
    expect(forward.y).toBeCloseTo(0, 6);
    const camUp = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    expect(camUp.y).toBeCloseTo(1, 6);
  });
});
