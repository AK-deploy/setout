import * as THREE from 'three';
import { OneEuro3 } from './oneEuro';

/**
 * Fuses the pose from the printed code with the phone's motion sensors.
 *
 * The code gives position and orientation, but its tilt is noisy at a distance. The sensors
 * give orientation that is smooth and knows where down is, but drifts and has no position.
 * So: every frame that sees the code yields one estimate of how the sensors' world frame sits
 * in the code's frame. Those estimates are averaged and levelled against gravity; each frame is
 * then posed from the average and the sensor reading at that instant. When the code leaves the
 * view the model stays put: turning still works, walking does not, and the hold times out.
 */

export interface Fused {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  /** `locked` while the code is in view, `held` while the sensors carry the pose alone. */
  state: 'locked' | 'held';
  /** How far gravity corrected the code's tilt, degrees. */
  levelled: number;
}

export const FUSION = {
  /** Longest the sensors may carry the pose with no code in view, seconds. */
  holdSeconds: 90,
  /** Largest tilt correction gravity may apply, degrees. Beyond it the sheet is not plumb. */
  maxLevelDeg: 8,
  /** How fast the world estimate follows new samples: the weight of one new sample. */
  blend: 0.08,
  /** A sample this far from the average, degrees, is a flipped pose and is dropped. */
  rejectDeg: 25,
} as const;

export class Fusion {
  private world: THREE.Quaternion | undefined;
  private samples = 0;
  private readonly position = new OneEuro3(0.8, 0.6);
  private lastPosition: THREE.Vector3 | undefined;
  private lastSeen: number | undefined;
  private levelled = 0;

  /** `up` is the direction of "up" in the code's frame. */
  constructor(private readonly up: THREE.Vector3) {}

  reset() {
    this.world = undefined;
    this.samples = 0;
    this.position.reset();
    this.lastPosition = undefined;
    this.lastSeen = undefined;
  }

  get locked(): boolean {
    return this.world !== undefined;
  }

  /**
   * A frame in which the code was found. `camera` is the camera in the code's frame from the
   * solver; `sensor` is the camera's orientation in the sensors' world, if sensors are on.
   */
  see(camera: { position: THREE.Vector3; quaternion: THREE.Quaternion }, sensor: THREE.Quaternion | undefined, t: number): Fused {
    const p = this.position.filter([camera.position.x, camera.position.y, camera.position.z], t);
    this.lastPosition = new THREE.Vector3(p[0], p[1], p[2]);
    this.lastSeen = t;
    if (!sensor) {
      this.world = undefined;
      return { position: this.lastPosition.clone(), quaternion: camera.quaternion.clone(), state: 'locked', levelled: 0 };
    }
    // code←world = code←camera · (world←camera)⁻¹
    const sample = camera.quaternion.clone().multiply(sensor.clone().invert());
    if (!this.world) {
      this.world = sample;
      this.samples = 1;
    } else {
      const off = (this.world.angleTo(sample) * 180) / Math.PI;
      if (off < FUSION.rejectDeg || this.samples < 5) {
        this.samples++;
        // A running mean at first, then a slow follower, so early noise is averaged out fast.
        this.world.slerp(sample, Math.max(FUSION.blend, 1 / this.samples));
      }
    }
    return this.pose(sensor, 'locked');
  }

  /** A frame in which the code was not found. Undefined when there is nothing to hold, or the hold ran out. */
  hold(sensor: THREE.Quaternion | undefined, t: number): Fused | undefined {
    if (!sensor || !this.world || !this.lastPosition || this.lastSeen === undefined) return undefined;
    if (t - this.lastSeen > FUSION.holdSeconds) return undefined;
    return this.pose(sensor, 'held');
  }

  /** Seconds since the code was last seen. */
  sinceSeen(t: number): number {
    return this.lastSeen === undefined ? Number.POSITIVE_INFINITY : t - this.lastSeen;
  }

  private pose(sensor: THREE.Quaternion, state: Fused['state']): Fused {
    const world = this.level(this.world as THREE.Quaternion);
    return {
      position: (this.lastPosition as THREE.Vector3).clone(),
      quaternion: world.multiply(sensor),
      state,
      levelled: this.levelled,
    };
  }

  /** Turn the world estimate by the smallest rotation that makes the sensors' up the code's up. */
  private level(world: THREE.Quaternion): THREE.Quaternion {
    const sensedUp = new THREE.Vector3(0, 1, 0).applyQuaternion(world);
    const angle = (sensedUp.angleTo(this.up) * 180) / Math.PI;
    this.levelled = angle;
    if (angle > FUSION.maxLevelDeg) return world.clone();
    const fix = new THREE.Quaternion().setFromUnitVectors(sensedUp, this.up);
    return fix.multiply(world);
  }
}
