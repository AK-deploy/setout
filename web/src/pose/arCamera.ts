import * as THREE from 'three';
import type { Anchor, Project } from '../../../shared/types';
import type { Intrinsics, Pose } from '../../../shared/pose/pose';

/**
 * Between the pose solver and the renderer. The scene is drawn in the printed code's own frame:
 * the model sits in a group whose matrix places it relative to the code, and the camera moves
 * in that frame as the solver reports.
 */

/** Model coordinates to code coordinates for one anchor. */
export function anchorMatrix(anchor: Anchor, project: Project): THREE.Matrix4 {
  const [px, py, pz] = anchor.position;
  if (anchor.kind === 'upright') {
    // The code's axes written in model coordinates: x to the reader's right, y up, z out of the sheet.
    const c = Math.cos(anchor.yaw);
    const s = Math.sin(anchor.yaw);
    const codeToModel = new THREE.Matrix4().makeBasis(new THREE.Vector3(c, 0, -s), new THREE.Vector3(0, 1, 0), new THREE.Vector3(s, 0, c));
    codeToModel.setPosition(px, py, pz);
    return codeToModel.invert();
  }
  // Desk sheet: the code lies flat. Model X runs along the code's x, model up is out of the
  // paper, and the front of the building (high Z) faces the reader at the foot of the page.
  const k = 1 / anchor.scaleDown;
  const depth = (project.gridZ[project.gridZ.length - 1] ?? 0) * k;
  const lift = anchor.codeSize / 2 + 0.02 + depth / 2;
  const turn = new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -1, 0));
  return new THREE.Matrix4()
    .makeTranslation(0, lift, 0)
    .multiply(turn)
    .multiply(new THREE.Matrix4().makeScale(k, k, k))
    .multiply(new THREE.Matrix4().makeTranslation(-px, -py, -pz));
}

/** Which way is up in the code's frame: along the sheet for an upright one, out of it for a desk one. */
export function codeUp(anchor: Anchor): THREE.Vector3 {
  return anchor.kind === 'upright' ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
}

const FLIP = new THREE.Matrix4().makeScale(1, -1, -1);

/** Where the camera is in the code's frame, as a position and a rotation (renderer conventions). */
export function cameraFromPose(pose: Pose): { position: THREE.Vector3; quaternion: THREE.Quaternion } {
  const r = pose.r;
  // Vision camera from code: [R | t]. Renderer camera = flip · vision camera. World = inverse.
  const view = new THREE.Matrix4().set(r[0], r[1], r[2], pose.t[0], r[3], r[4], r[5], pose.t[1], r[6], r[7], r[8], pose.t[2], 0, 0, 0, 1);
  const world = FLIP.clone().multiply(view).invert();
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  world.decompose(position, quaternion, new THREE.Vector3());
  return { position, quaternion };
}

/** Give a camera the field of view of the real one. The principal point is taken as the centre. */
export function applyIntrinsics(camera: THREE.PerspectiveCamera, k: Intrinsics, width: number, height: number, near: number, far: number) {
  camera.fov = (2 * Math.atan(height / 2 / k.f) * 180) / Math.PI;
  camera.aspect = width / height;
  camera.near = near;
  camera.far = far;
  camera.updateProjectionMatrix();
}

const zee = new THREE.Vector3(0, 0, 1);
const q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));

/**
 * The orientation of the rear camera in the motion sensors' world frame (Y up), from a
 * device-orientation reading in degrees and the screen's rotation.
 */
export function sensorQuaternion(alpha: number, beta: number, gamma: number, screenAngle: number): THREE.Quaternion {
  const rad = Math.PI / 180;
  const euler = new THREE.Euler(beta * rad, alpha * rad, -gamma * rad, 'YXZ');
  return new THREE.Quaternion()
    .setFromEuler(euler)
    .multiply(q1)
    .multiply(new THREE.Quaternion().setFromAxisAngle(zee, -screenAngle * rad));
}
