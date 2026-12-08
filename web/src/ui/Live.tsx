import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Anchor, Project } from '../../../shared/types';
import { type Capture, DesignScenes, capture } from '../check/capture';
import { SCOPES, type Scope } from '../../../shared/check/marks';
import { CameraRefused, type CameraRefusal, type CheckProblem, cameraRefusal, problemOf } from '../check/problem';
import { sendCheck } from '../check/run';
import { useT } from '../lib/i18n';
import { useProject } from '../lib/project';
import { navigate, paths, useQuery, withQuery } from '../lib/router';
import { forget, recall, remember } from '../lib/session';
import { anchorMatrix, applyIntrinsics, cameraFromPose, codeUp, sensorQuaternion } from '../pose/arCamera';
import { FUSION, Fusion } from '../pose/fusion';
import { type Corners, type Intrinsics, type Pose, focalFromCorners, focalFromPlane, median, solvePlanar, solvePose } from '../../../shared/pose/pose';
import { anchorLink, readAnchorLink } from '../../../shared/qr/link';
import { WORDS } from '../../../shared/words';
import type { QrReply, QrRequest } from '../qr/worker';
import { designOverlay, tokenColours } from '../scene/lines';
import { Button, FootBand, Header, LoadingState, PhonePage, StatePage, StateMessage, useFrame } from './kit';
import { LiveBand, type Lock } from './capture/LiveBand';
import { LiveStart } from './capture/LiveStart';
import { PhotoCheck } from './capture/PhotoCheck';
import { ScopeFields } from './capture/Scope';
import { ProblemBody, ProblemFoot } from './capture/ProblemBody';
import { WaitBand, waitWhat } from './capture/WaitBand';
import { useCheckTimes, useNoModel } from './capture/hooks';
import { CAP, scopeLine, sheetLine, tell } from './capture/words';
import { rememberJustMade } from './result';

/** Focal length as a share of the frame's longer side, for a typical phone's main camera. */
const DEFAULT_FOCAL = 0.78;

interface DeviceOrientationWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

interface Session {
  stop(): void;
  /** The current frame and pose, ready to be checked, and the same frame with the design drawn on it. Undefined when there is no lock. */
  snapshot(scope: Scope, storey: number | 'all'): { capture: Capture; still: HTMLCanvasElement } | undefined;
}

interface Callbacks {
  onLock(lock: Lock, detail: { distance?: number; error?: number; holdLeft?: number }): void;
  onCalibrated(): void;
  onWrongCode(): void;
}

/** Everything that runs while the camera is on: detection, pose, fusion and drawing. */
async function startSession(project: Project, anchor: Anchor, video: HTMLVideoElement, canvas: HTMLCanvasElement, sensorsAllowed: boolean, cb: Callbacks): Promise<Session> {
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
  video.srcObject = stream;
  await video.play();
  const width = video.videoWidth;
  const height = video.videoHeight;
  if (!width || !height) {
    for (const track of stream.getTracks()) track.stop();
    throw new CameraRefused('no_picture');
  }

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const overlay = designOverlay(project.elements, tokenColours());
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
    if (stage && stage.clientWidth > 0) overlay.setResolution(width, height, 1 / Math.max(stage.clientWidth / width, stage.clientHeight / height));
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

  const worker = new Worker(new URL('../qr/worker.ts', import.meta.url), { type: 'module' });
  const grab = document.createElement('canvas');
  grab.width = width;
  grab.height = height;
  const grabCtx = grab.getContext('2d', { willReadFrequently: true });
  let waiting = false;
  let requestId = 0;
  let sentSensor: THREE.Quaternion | undefined;
  let sentAt = 0;
  let previous: Pose | undefined;
  let lastError: number | undefined;
  let lastDistance: number | undefined;
  let noSensorPose: { position: THREE.Vector3; quaternion: THREE.Quaternion; at: number } | undefined;
  const focals: number[] = [];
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
      if (named) cb.onWrongCode();
      return;
    }
    const corners = found.corners as Corners;
    // The refined pattern centres pose the camera far better than the decoder's corners.
    const model = found.points?.map((p) => p.model);
    const image = found.points?.map((p) => p.image);
    if (!calibrated) {
      const f = model && image ? focalFromPlane(model, image, width, height) : focalFromCorners(corners, width, height);
      if (f) focals.push(f);
      if (focals.length >= 14) {
        const f0 = median(focals);
        if (f0) {
          k = { ...k, f: f0 };
          applyIntrinsics(camera, k, width, height, near, far);
          remember('focal', f0 / long);
          calibrated = true;
          previous = undefined;
          fusion.reset();
          cb.onCalibrated();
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
      grabCtx.drawImage(video, 0, 0, width, height);
      const data = grabCtx.getImageData(0, 0, width, height);
      waiting = true;
      requestId++;
      sentSensor = sensor?.clone();
      sentAt = t;
      const message: QrRequest = { id: requestId, width, height, pixels: data.data.buffer, codeSize: anchor.codeSize };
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
    renderer.render(scene, camera);
    if (lock !== lastLock || t - lastReport > 0.5) {
      lastLock = lock;
      lastReport = t;
      cb.onLock(lock, {
        ...(lastDistance !== undefined ? { distance: lastDistance } : {}),
        ...(lastError !== undefined ? { error: lastError } : {}),
        ...(lock === 'held' ? { holdLeft: Math.max(0, FUSION.holdSeconds - since) } : {}),
      });
    }
  };
  loop();

  return {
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

type Phase = { at: 'before' } | { at: 'camera' } | { at: 'waiting'; startedAt: number; marks: number; still: string } | { at: 'problem'; problem: CheckProblem };

/** Live view for one printed sheet: the design over the camera picture, locked to the code. */
export function Live({ projectId, anchorId }: { projectId: string; anchorId: string }) {
  const { t, w, lang } = useT();
  const query = useQuery();
  const loaded = useProject(projectId);
  const frame = useFrame();
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const session = useRef<Session>(undefined);
  const stopper = useRef<AbortController>(undefined);
  const alive = useRef(true);
  const [phase, setPhase] = useState<Phase>({ at: 'before' });
  const [refusal, setRefusal] = useState<CameraRefusal>();
  const [options, setOptions] = useState(false);
  const [starting, setStarting] = useState(false);
  const [lock, setLock] = useState<Lock>('searching');
  const [detail, setDetail] = useState<{ distance?: number; error?: number; holdLeft?: number }>({});
  const [calibrated, setCalibrated] = useState(() => recall<number>('focal') !== undefined);
  const [wrongCode, setWrongCode] = useState(false);
  const [scope, setScope] = useState<Scope>(SCOPES[0] as Scope);
  const [storey, setStorey] = useState<number | 'all'>('all');
  const times = useCheckTimes();
  const noModel = useNoModel();

  const project = loaded.state === 'ready' ? loaded.project : undefined;
  const anchor = project?.anchors.find((a) => a.id === anchorId);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // A floor sheet lies on a table at 1:50: its code opens the planned units, never the structure check.
  useEffect(() => {
    if (project && anchor?.floor) navigate(paths.units(project.id, anchor.id), true);
  }, [project, anchor]);

  const stop = useCallback(() => {
    session.current?.stop();
    session.current = undefined;
    setLock('searching');
    setOptions(false);
    // A wait or a problem page stays when the phone sleeps.
    setPhase((p) => (p.at === 'camera' ? { at: 'before' } : p));
  }, []);
  useEffect(() => stop, [stop]);

  // A phone that goes to sleep or switches app should let go of the camera.
  useEffect(() => {
    const hidden = () => {
      if (document.hidden && session.current) stop();
    };
    document.addEventListener('visibilitychange', hidden);
    return () => document.removeEventListener('visibilitychange', hidden);
  }, [stop]);

  const start = async () => {
    if (!project || !anchor || !video.current || !canvas.current || starting) return;
    setRefusal(undefined);
    setStarting(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new CameraRefused('unsupported');
      // iOS asks for the motion sensors separately, and only from a tap.
      let allowed = typeof DeviceOrientationEvent !== 'undefined';
      const ask = (typeof DeviceOrientationEvent !== 'undefined' ? (DeviceOrientationEvent as unknown as DeviceOrientationWithPermission) : {}).requestPermission;
      if (ask) allowed = (await ask().catch(() => 'denied')) === 'granted';
      session.current = await startSession(project, anchor, video.current, canvas.current, allowed, {
        onLock: (l, d) => {
          setLock(l);
          setDetail(d);
        },
        onCalibrated: () => setCalibrated(true),
        onWrongCode: () => setWrongCode(true),
      });
      setPhase({ at: 'camera' });
    } catch (e) {
      setRefusal(cameraRefusal(e));
    } finally {
      setStarting(false);
    }
  };

  const check = async () => {
    if (!project || !anchor || !session.current || phase.at !== 'camera') return;
    try {
      const shot = session.current.snapshot(scope, storey);
      if (!shot) {
        setPhase({ at: 'problem', problem: { kind: 'unsent', reason: 'not_locked' } });
        return;
      }
      if (shot.capture.marks.length === 0) {
        setPhase({ at: 'problem', problem: { kind: 'unsent', reason: 'nothing_in_view' } });
        return;
      }
      stopper.current = new AbortController();
      setPhase({ at: 'waiting', startedAt: Date.now(), marks: shot.capture.marks.length, still: shot.still.toDataURL('image/jpeg', 0.85) });
      const run = await sendCheck(shot.capture, { projectId: project.id, anchorId: anchor.id, source: 'live' }, stopper.current.signal);
      rememberJustMade(run.id, { notJudged: { hidden: shot.capture.hidden, leftOut: shot.capture.leftOut } });
      if (alive.current) navigate(paths.check(run.id));
    } catch (e) {
      if (alive.current) setPhase({ at: 'problem', problem: problemOf(e) });
    }
  };

  if (loaded.state === 'loading') {
    return (
      <StatePage>
        <LoadingState />
      </StatePage>
    );
  }
  if (loaded.state === 'error' || !project) {
    return (
      <StatePage>
        <StateMessage alert lang="en" what={loaded.state === 'error' ? loaded.message : ''} action={<Button kind="paper" to={paths.home}>{w(WORDS.goToStart)}</Button>} />
      </StatePage>
    );
  }
  if (!anchor) {
    return (
      <StatePage project={project.name}>
        <StateMessage what={tell(t, CAP.noSheet, { id: anchorId })} action={<Button kind="paper" to={paths.sheets(project.id)}>{tell(t, CAP.seeSheets)}</Button>} />
      </StatePage>
    );
  }

  if (anchor.floor) {
    return (
      <StatePage project={project.name}>
        <LoadingState />
      </StatePage>
    );
  }

  if (query.get('photo') === '1') return <PhotoCheck project={project} />;

  const live = phase.at === 'camera' || phase.at === 'waiting';
  const ready = lock === 'locked' || lock === 'held';
  const view = sheetLine(anchor, lang);
  const link = anchorLink(location.origin, project.id, anchor.id);

  const title = phase.at === 'before' ? tell(t, CAP.start) : phase.at === 'camera' ? view : phase.at === 'waiting' ? tell(t, CAP.running) : tell(t, CAP.failed);

  let foot;
  if (phase.at === 'before') {
    foot = (
      <FootBand
        layout="stack"
        main={<Button onClick={start} blocked={starting} sub={starting ? tell(t, CAP.starting) : undefined}>{refusal ? w(WORDS.tryAgain) : tell(t, CAP.start)}</Button>}
        other={<Button kind="alt" to={withQuery(paths.live(project.id, anchor.id), { photo: 1 })}>{tell(t, CAP.photoInstead)}</Button>}
      />
    );
  } else if (phase.at === 'camera') {
    foot = (
      <LiveBand
        lock={lock}
        {...(lock === 'locked' && detail.distance !== undefined ? { distanceM: detail.distance } : {})}
        {...(detail.holdLeft !== undefined ? { holdLeftS: detail.holdLeft } : {})}
        wrongCode={wrongCode}
        sheetId={anchor.id}
        scopeText={scopeLine(scope, storey, lang, t)}
        options={options}
        onOptions={setOptions}
        pickers={<ScopeFields project={project} scope={scope} storey={storey} onScope={setScope} onStorey={setStorey} />}
        onCheck={check}
        onStop={stop}
      />
    );
  } else if (phase.at === 'waiting') {
    foot = <WaitBand what={waitWhat(phase.marks, t)} startedAt={phase.startedAt} {...(times ? { times } : {})} onStop={() => stopper.current?.abort()} />;
  } else {
    foot = <ProblemFoot problem={phase.problem} at="live" onMain={() => setPhase(session.current ? { at: 'camera' } : { at: 'before' })} />;
  }

  return (
    <PhonePage title={title} className={live ? 'cap' : undefined} mainClassName={live ? 'cap-main' : undefined} header={<Header project={project.name} place={view} />} foot={foot}>
      <div className="cap-stage" hidden={!live}>
        <video ref={video} playsInline muted aria-label={tell(t, ready ? CAP.cameraAltDesign : CAP.cameraAlt, { view })} />
        <canvas ref={canvas} aria-hidden="true" />
        {phase.at === 'waiting' ? <img className="cap-still" src={phase.still} alt={tell(t, CAP.cameraAltDesign, { view })} /> : null}
      </div>
      {phase.at === 'before' ? (
        <LiveStart
          project={project}
          anchor={anchor}
          {...(refusal ? { refusal } : {})}
          noModel={noModel}
          calibrated={calibrated}
          onMeasureAgain={() => {
            forget('focal');
            setCalibrated(false);
          }}
          wide={frame === 'wide'}
          link={link}
        />
      ) : null}
      {phase.at === 'problem' ? <ProblemBody problem={phase.problem} at="live" /> : null}
    </PhonePage>
  );
}
