import * as THREE from 'three';
import type { Anchor, BuildingElement, Project } from '../../../../shared/types';
import type { Scope } from '../../../../shared/check/marks';
import { type Capture, DesignScenes, capture } from '../../check/capture';
import { CameraRefused } from '../../check/problem';
import { recall, remember } from '../../lib/session';
import { anchorMatrix, applyIntrinsics, cameraFromPose, codeUp, sensorQuaternion } from '../../pose/arCamera';
import { FUSION, Fusion } from '../../pose/fusion';
import { type Corners, type Intrinsics, type Pose, focalFromCorners, focalFromPlane, median, solvePlanar, solvePose } from '../../../../shared/pose/pose';
import { readAnchorLink } from '../../../../shared/qr/link';
import type { QrReply, QrRequest } from '../../qr/worker';
import { designOverlay, tokenColours } from '../../scene/lines';

/**
 * The camera and the pose loop: what starts the camera, finds the printed code, solves the pose and holds it on the
 * motion sensors, with the design drawn over the picture. The live page and the planned-units page both run it.
 * It holds no words and no components.
 */

export type Lock = 'searching' | 'locked' | 'held' | 'lost';

/** Focal length as a share of the frame's longer side, for a typical phone's main camera. */
const DEFAULT_FOCAL = 0.78;

/** The longer side, in pixels, of the picture the code finder reads when the stream is larger. */
const FINDER_LONG = 1280;

/** A frame whose pose was solved, in the stream's own pixels. */
export interface LiveFrame {
  width: number;
  height: number;
  pose: Pose;
  k: Intrinsics;
  corners: Corners;
  calibrated: boolean;
}

/** What goes with a lock report: the figures that are known, and the seconds the sensors can still hold. */
export interface LockDetail {
  distance?: number;
  error?: number;
  holdLeft?: number;
}

export interface LiveSession {
  stop(): void;
  readonly width: number;
  readonly height: number;
  readonly camera: THREE.PerspectiveCamera;
  /** The latest solved frame; undefined with no lock. */
  frame(): LiveFrame | undefined;
  /** The current video frame at the stream's own size, as a JPEG; undefined with no lock. */
  still(quality?: number): Promise<Blob | undefined>;
  /** The current frame and pose, ready to be checked, and the same frame with the design drawn on it. Undefined when there is no lock. */
  snapshot(scope: Scope, storey: number | 'all'): { capture: Capture; still: HTMLCanvasElement } | undefined;
}

export interface LiveSessionOptions {
  project: Project;
  anchor: Anchor;
  video: HTMLVideoElement;
  canvas: HTMLCanvasElement;
  sensorsAllowed: boolean;
  /** A size to ask the stream for, as an `ideal`; 1280 by 720 when left out. */
  resolution?: { width: number; height: number };
  /** What the overlay draws; the project's elements when left out. */
  elements?: readonly BuildingElement[];
  /** A pose was solved (not while it is held or lost). */
  onFrame?: (frame: LiveFrame) => void;
  /** Once per animation frame, after the session has placed its camera and before it renders. */
  onRender?: (camera: THREE.PerspectiveCamera, lock: Lock) => void;
  onLock: (lock: Lock, detail: LockDetail) => void;
  onCalibrated: (calibrated: boolean) => void;
  /** First time on this phone: the code has been seen from station 1 (left), from station 2 (right). Told when either changes; never told on a phone that is already measured. */
  onStations?: (seen: [boolean, boolean]) => void;
  onWrongCode: (other: { projectId: string; anchorId: string }) => void;
}

/** The seconds the sensors can still hold the pose, given the seconds since the code was last seen. */
export function holdLeft(since: number): number {
  return Math.max(0, FUSION.holdSeconds - since);
}

/** The size of the picture the code finder reads: the stream's own, or one whose longer side is 1280 px. */
export function finderSize(width: number, height: number): { width: number; height: number } {
  const long = Math.max(width, height);
  if (long <= FINDER_LONG) return { width, height };
  const scale = FINDER_LONG / long;
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** The corners of the code, found in the finder's picture, as they are in the stream's picture. */
export function scaleCorners(corners: Corners, factor: number): Corners {
  return corners.map(([x, y]) => [x * factor, y * factor]) as Corners;
}

/** Readings of the focal length taken from each station before the camera counts as measured: 7 and 7, 14 in all as before. */
export const STATION_SAMPLES = 7;

/** A reading counts for a station only when the camera stands at least this far off the code's centre line, in degrees. */
export const STATION_MIN_DEG = 8;

/** The station the camera stands at: 0 on the left of the code's centre line as the code reads, 1 on the right; undefined within 8 degrees of straight on. The camera's place in the code's frame is -Rᵀt (x to the right as printed, y up as printed, z out of the paper). */
export function stationOf(pose: Pose): 0 | 1 | undefined {
  const { r, t } = pose;
  const x = -(r[0] * t[0] + r[3] * t[1] + r[6] * t[2]);
  const y = -(r[1] * t[0] + r[4] * t[1] + r[7] * t[2]);
  const z = -(r[2] * t[0] + r[5] * t[1] + r[8] * t[2]);
  const deg = (Math.atan2(x, Math.hypot(y, z)) * 180) / Math.PI;
  if (deg <= -STATION_MIN_DEG) return 0;
  if (deg >= STATION_MIN_DEG) return 1;
  return undefined;
}

export interface StationTally {
  counts: [number, number];
  focals: number[];
}

export const emptyTally = (): StationTally => ({ counts: [0, 0], focals: [] });

/** Take one reading into the tally. A reading with no focal length, from no station, or from a station that already has its 7 changes nothing. Returns whether a station has just got its last reading (the page is told then). */
export function tallyReading(tally: StationTally, station: 0 | 1 | undefined, focal: number | undefined): boolean {
  if (focal === undefined || station === undefined || tally.counts[station] >= STATION_SAMPLES) return false;
  tally.focals.push(focal);
  tally.counts[station] += 1;
  return tally.counts[station] === STATION_SAMPLES;
}

export const stationsSeen = (tally: StationTally): [boolean, boolean] => [tally.counts[0] >= STATION_SAMPLES, tally.counts[1] >= STATION_SAMPLES];

/** Everything that runs while the camera is on: detection, pose, fusion and drawing. */
export async function startLiveSession(options: LiveSessionOptions): Promise<LiveSession> {
  const { project, anchor, video, canvas, sensorsAllowed, resolution, elements, onFrame, onRender, onLock, onCalibrated, onStations, onWrongCode } = options;
  const ask = resolution ?? { width: 1280, height: 720 };
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: ask.width }, height: { ideal: ask.height } }, audio: false });
  video.srcObject = stream;
  await video.play();
  const width = video.videoWidth;
  const height = video.videoHeight;
  if (!width || !height) {
    for (const track of stream.getTracks()) track.stop();
    throw new CameraRefused('no_picture');
  }

  // With a size asked for, a large stream is not read whole on every frame: the finder and the drawing use a smaller size.
  const small = resolution ? finderSize(width, height) : { width, height };
  const toStream = width / small.width;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(1);
  renderer.setSize(small.width, small.height, false);
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const overlay = designOverlay(elements ?? project.elements, tokenColours());
  scene.add(overlay.object);
  const designs = new DesignScenes(project);

  const savedFocal = recall<number>('focal');
  const long = Math.max(width, height);
  let k: Intrinsics = { f: (savedFocal ?? DEFAULT_FOCAL) * long, cx: width / 2, cy: height / 2 };
  const camera = new THREE.PerspectiveCamera();
  // Distances in the scene are model metres; a desk sheet shows the model at 1:100.
  const near = 0.03 * anchor.scaleDown;
  const far = 400 * Math.max(1, anchor.scaleDown / 10);
  applyIntrinsics(camera, k, width, height, near, far);
  // The canvas has the video's pixels and is shown with object-fit: cover, so one CSS pixel is this many canvas pixels.
  const stage = canvas.parentElement;
  const fit = () => {
    if (stage && stage.clientWidth > 0) overlay.setResolution(small.width, small.height, 1 / Math.max(stage.clientWidth / small.width, stage.clientHeight / small.height));
  };
  fit();
  const watcher = new ResizeObserver(fit);
  if (stage) watcher.observe(stage);

  const toCode = anchorMatrix(anchor, project);
  const toModel = toCode.clone().invert();
  const fusion = new Fusion(codeUp(anchor));

  // Motion sensors, when the phone has them and the person allowed them.
  let sensor: THREE.Quaternion | undefined;
  const onOrientation = (e: DeviceOrientationEvent) => {
    if (e.alpha === null || e.beta === null || e.gamma === null) return;
    sensor = sensorQuaternion(e.alpha, e.beta, e.gamma, screen.orientation?.angle ?? 0);
  };
  if (sensorsAllowed) window.addEventListener('deviceorientation', onOrientation);

  const worker = new Worker(new URL('../../qr/worker.ts', import.meta.url), { type: 'module' });
  const grab = document.createElement('canvas');
  grab.width = small.width;
  grab.height = small.height;
  const grabCtx = grab.getContext('2d', { willReadFrequently: true });
  let waiting = false;
  let requestId = 0;
  let sentSensor: THREE.Quaternion | undefined;
  let sentAt = 0;
  let previous: Pose | undefined;
  let lastError: number | undefined;
  let lastDistance: number | undefined;
  let lastFrame: LiveFrame | undefined;
  let noSensorPose: { position: THREE.Vector3; quaternion: THREE.Quaternion; at: number } | undefined;
  const tally = emptyTally();
  let calibrated = savedFocal !== undefined;
  let visible = false;
  let stopped = false;

  worker.onmessage = (event: MessageEvent<QrReply>) => {
    waiting = false;
    if (stopped || event.data.id !== requestId) return;
    const found = event.data.found;
    if (!found) {
      previous = undefined;
      return;
    }
    // Another sheet in view must not move the model: only this anchor's code counts.
    const named = readAnchorLink(found.text);
    if (!named || named.projectId !== project.id || named.anchorId !== anchor.id) {
      if (named) onWrongCode(named);
      return;
    }
    // What the finder found is in its own picture; the pose is solved in the stream's pixels.
    const corners = toStream === 1 ? (found.corners as Corners) : scaleCorners(found.corners as Corners, toStream);
    // The refined pattern centres pose the camera far better than the decoder's corners.
    const model = found.points?.map((p) => p.model);
    const image = found.points?.map((p) => (toStream === 1 ? p.image : ([p.image[0] * toStream, p.image[1] * toStream] as typeof p.image)));
    if (!calibrated) {
      const f = model && image ? focalFromPlane(model, image, width, height) : focalFromCorners(corners, width, height);
      // Which side of the code the camera stands on does not depend on the focal length.
      const seenFrom = model && image ? solvePlanar(model, image, k, previous) : solvePose(corners, k, anchor.codeSize, previous);
      if (tallyReading(tally, seenFrom ? stationOf(seenFrom.pose) : undefined, f ?? undefined)) onStations?.(stationsSeen(tally));
      const seen = stationsSeen(tally);
      if (seen[0] && seen[1]) {
        const f0 = median(tally.focals);
        if (f0) {
          k = { ...k, f: f0 };
          applyIntrinsics(camera, k, width, height, near, far);
          remember('focal', f0 / long);
          calibrated = true;
          previous = undefined;
          fusion.reset();
          onCalibrated(true);
        }
      }
    }
    const solved = model && image ? solvePlanar(model, image, k, previous) : solvePose(corners, k, anchor.codeSize, previous);
    const side = Math.hypot(corners[1][0] - corners[0][0], corners[1][1] - corners[0][1]);
    if (!solved || solved.error > Math.max(2.5, side * 0.05)) {
      previous = undefined;
      return;
    }
    previous = solved.pose;
    lastError = solved.error;
    lastDistance = Math.hypot(solved.pose.t[0], solved.pose.t[1], solved.pose.t[2]);
    const fused = fusion.see(cameraFromPose(solved.pose), sentSensor, sentAt);
    if (!sentSensor) noSensorPose = { position: fused.position, quaternion: fused.quaternion, at: sentAt };
    lastFrame = { width, height, pose: solved.pose, k, corners, calibrated };
    onFrame?.(lastFrame);
  };

  const place = (position: THREE.Vector3, quaternion: THREE.Quaternion) => {
    // The pose is in the code's frame; the scene is in model metres.
    const world = new THREE.Matrix4().compose(position, quaternion, new THREE.Vector3(1, 1, 1));
    const inModel = toModel.clone().multiply(world);
    inModel.decompose(camera.position, camera.quaternion, new THREE.Vector3());
    camera.scale.set(1, 1, 1);
    camera.updateMatrixWorld(true);
  };

  let frame = 0;
  let lastLock: Lock = 'searching';
  let lastReport = 0;
  const loop = () => {
    if (stopped) return;
    frame = requestAnimationFrame(loop);
    const t = performance.now() / 1000;
    if (!waiting && grabCtx && video.readyState >= 2) {
      grabCtx.drawImage(video, 0, 0, small.width, small.height);
      const data = grabCtx.getImageData(0, 0, small.width, small.height);
      waiting = true;
      requestId++;
      sentSensor = sensor?.clone();
      sentAt = t;
      const message: QrRequest = { id: requestId, width: small.width, height: small.height, pixels: data.data.buffer, codeSize: anchor.codeSize };
      worker.postMessage(message, [data.data.buffer]);
    }

    let lock: Lock = 'searching';
    const since = fusion.sinceSeen(t);
    if (sensor && fusion.locked) {
      const held = fusion.hold(sensor, t);
      if (held) {
        place(held.position, held.quaternion);
        lock = since < 0.6 ? 'locked' : 'held';
      } else lock = 'lost';
    } else if (noSensorPose && t - noSensorPose.at < 1.2) {
      place(noSensorPose.position, noSensorPose.quaternion);
      lock = 'locked';
    } else if (Number.isFinite(since)) {
      lock = 'lost';
    }
    visible = lock === 'locked' || lock === 'held';
    overlay.object.visible = visible;
    overlay.setHeld(lock === 'held');
    if (visible) overlay.update(camera);
    onRender?.(camera, lock);
    renderer.render(scene, camera);
    if (lock !== lastLock || t - lastReport > 0.5) {
      lastLock = lock;
      lastReport = t;
      onLock(lock, {
        ...(lastDistance !== undefined ? { distance: lastDistance } : {}),
        ...(lastError !== undefined ? { error: lastError } : {}),
        ...(lock === 'held' ? { holdLeft: holdLeft(since) } : {}),
      });
    }
  };
  loop();

  return {
    width,
    height,
    camera,
    stop() {
      stopped = true;
      cancelAnimationFrame(frame);
      window.removeEventListener('deviceorientation', onOrientation);
      worker.terminate();
      for (const track of stream.getTracks()) track.stop();
      video.srcObject = null;
      watcher.disconnect();
      designs.dispose();
      overlay.dispose();
      renderer.dispose();
    },
    frame() {
      return visible ? lastFrame : undefined;
    },
    async still(quality = 0.85) {
      if (!visible) return undefined;
      const picture = document.createElement('canvas');
      picture.width = width;
      picture.height = height;
      picture.getContext('2d')?.drawImage(video, 0, 0, width, height);
      return new Promise<Blob | undefined>((done) => picture.toBlob((blob) => done(blob ?? undefined), 'image/jpeg', quality));
    },
    snapshot(scope, storey) {
      if (!visible) return undefined;
      // The lines are copied in the same call that draws them, before the browser clears the drawing buffer.
      const still = document.createElement('canvas');
      still.width = width;
      still.height = height;
      const stillCtx = still.getContext('2d');
      stillCtx?.drawImage(video, 0, 0, width, height);
      overlay.update(camera);
      renderer.render(scene, camera);
      stillCtx?.drawImage(canvas, 0, 0, width, height);
      const scale = Math.min(1, 1280 / long);
      const photo = document.createElement('canvas');
      photo.width = Math.round(width * scale);
      photo.height = Math.round(height * scale);
      photo.getContext('2d')?.drawImage(video, 0, 0, photo.width, photo.height);
      const shot = camera.clone();
      shot.updateMatrixWorld(true);
      const cap = capture({ renderer, designs, camera: shot, photo, scope, storey });
      // With a desk sheet the scene is in model metres, so `atM` and each depth are model metres,
      // while `codeDistanceM` is the real distance to the paper.
      if (cap.view && lastDistance !== undefined) cap.view = { ...cap.view, codeDistanceM: Math.round(lastDistance * 1000) / 1000 };
      return { capture: cap, still };
    },
  };
}
