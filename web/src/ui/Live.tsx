import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { CheckRun } from '../../../shared/api';
import { DEMO_PROJECT_ID } from '../../../shared/demo';
import type { Anchor, Project } from '../../../shared/types';
import { DesignScenes, capture } from '../check/capture';
import { SCOPES, type Scope } from '../../../shared/check/marks';
import { type Stage, sendCheck } from '../check/run';
import { ApiFailure } from '../lib/api';
import { useT } from '../lib/i18n';
import { useProject } from '../lib/project';
import { Link } from '../lib/router';
import { forget, recall, remember } from '../lib/session';
import { anchorMatrix, applyIntrinsics, cameraFromPose, codeUp, sensorQuaternion } from '../pose/arCamera';
import { FUSION, Fusion } from '../pose/fusion';
import { type Corners, type Intrinsics, type Pose, focalFromCorners, focalFromPlane, median, solvePlanar, solvePose } from '../../../shared/pose/pose';
import { anchorLink, readAnchorLink } from '../../../shared/qr/link';
import type { QrReply, QrRequest } from '../qr/worker';
import { buildElements, designLights, designMaterials, disposeTree } from '../scene/build';
import { LAYERS, type LayerId, layerOf } from '../../../shared/scene/palette';
import { Progress, ScopePicker } from './CheckControls';
import { Findings } from './Findings';
import { QrCode } from './QrCode';
import { StatStrip } from './RunSummary';
import { StandInResultStamp } from './Stamp';
import { Notice } from './bits';

type Lock = 'searching' | 'locked' | 'held' | 'lost';

/** Focal length as a share of the frame's longer side, for a typical phone's main camera. */
const DEFAULT_FOCAL = 0.78;

interface DeviceOrientationWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

interface Session {
  stop(): void;
  setOpacity(v: number): void;
  setLayers(layers: ReadonlySet<LayerId>): void;
  /** The current frame and pose, ready to be checked. Undefined when there is no lock. */
  snapshot(scope: Scope, storey: number | 'all'): ReturnType<typeof capture> | undefined;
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
    throw new Error('The camera gave no picture.');
  }

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  scene.add(...designLights());
  let materials = designMaterials(0.55);
  let model = buildElements(project.elements, materials);
  scene.add(model);
  const designs = new DesignScenes(project);

  const savedFocal = recall<number>('focal');
  const long = Math.max(width, height);
  let k: Intrinsics = { f: (savedFocal ?? DEFAULT_FOCAL) * long, cx: width / 2, cy: height / 2 };
  const camera = new THREE.PerspectiveCamera();
  // Distances in the scene are model metres; a desk sheet shows the model at 1:100.
  const near = 0.03 * anchor.scaleDown;
  const far = 400 * Math.max(1, anchor.scaleDown / 10);
  applyIntrinsics(camera, k, width, height, near, far);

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
    model.visible = visible;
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
      designs.dispose();
      disposeTree(scene);
      renderer.dispose();
    },
    setOpacity(v) {
      scene.remove(model);
      disposeTree(model);
      materials = designMaterials(v);
      const layers = new Set<LayerId>();
      for (const g of model.children) if (g.visible) layers.add(layerOf((g.userData.element as { kind: Parameters<typeof layerOf>[0] }).kind));
      model = buildElements(project.elements, materials);
      for (const g of model.children) g.visible = layers.has(layerOf((g.userData.element as { kind: Parameters<typeof layerOf>[0] }).kind));
      scene.add(model);
    },
    setLayers(layers) {
      for (const g of model.children) g.visible = layers.has(layerOf((g.userData.element as { kind: Parameters<typeof layerOf>[0] }).kind));
    },
    snapshot(scope, storey) {
      if (!visible) return undefined;
      const scale = Math.min(1, 1280 / long);
      const photo = document.createElement('canvas');
      photo.width = Math.round(width * scale);
      photo.height = Math.round(height * scale);
      photo.getContext('2d')?.drawImage(video, 0, 0, photo.width, photo.height);
      const shot = camera.clone();
      shot.updateMatrixWorld(true);
      return capture({ renderer, designs, camera: shot, photo, scope, storey });
    },
  };
}

/** The glyph of the tracking stamp. Each state has its own silhouette, so the word is never the only signal. */
function LockGlyph({ lock }: { lock: Lock }) {
  return (
    <svg className="glyph" viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="miter" aria-hidden="true" focusable="false">
      {lock === 'locked' && (
        <>
          <circle cx="10" cy="10" r="9" fill="currentColor" stroke="none" />
          <path className="knock" d="M5.6 10.4l3.1 3.1 5.8-6.6" />
        </>
      )}
      {lock === 'searching' && (
        <>
          <circle cx="10" cy="10" r="8.5" strokeDasharray="3.2 2.6" />
          <path d="M10 5v3M10 12v3M5 10h3M12 10h3" />
        </>
      )}
      {lock === 'held' && (
        <>
          <rect x="2" y="2" width="16" height="16" />
          <path d="M7.5 6.5v7M12.5 6.5v7" />
        </>
      )}
      {lock === 'lost' && (
        <>
          <rect x="2" y="2" width="16" height="16" strokeDasharray="3.2 2.6" />
          <path d="M6.2 6.2l7.6 7.6M13.8 6.2l-7.6 7.6" />
        </>
      )}
    </svg>
  );
}

/** The grab handle and Close of a bottom sheet. The handle is a real button: it makes the sheet taller or shorter again. */
function SheetTop({ tall, onTall, onClose }: { tall?: boolean; onTall?: () => void; onClose: () => void }) {
  const { t } = useT();
  return (
    <div className="sheet-top">
      <span />
      {onTall ? (
        <button type="button" className="sheet-handle" aria-expanded={tall} aria-label={tall ? t('Make the list shorter', 'सूची को छोटा करें') : t('Make the list taller', 'सूची को बड़ा करें')} onClick={onTall}>
          <span className="grab" aria-hidden="true" />
        </button>
      ) : (
        <span className="sheet-handle plain" aria-hidden="true">
          <span className="grab" />
        </span>
      )}
      <button type="button" className="btn ghost sheet-close" onClick={onClose}>
        {t('Close', 'बंद करें')}
      </button>
    </div>
  );
}

/** "N findings, M for a person": the one line that opens the result sheet. */
function sheetLine(run: CheckRun, t: (en: string, hi: string) => string): string {
  const open = run.findings.filter((f) => f.status !== 'as_designed').length;
  const person = run.findings.filter((f) => f.handoff && !f.decision).length;
  return t(`${open} finding${open === 1 ? '' : 's'}, ${person} for a person`, `${open} नतीजे, ${person} इंसान के लिए`);
}

/** An error or a permission state: a full-width outlined notice that stays until it is dealt with, with a 56 px retry. */
function LiveError({ children, retry, onRetry }: { children: ReactNode; retry: string; onRetry: () => void }) {
  return (
    <div className="live-error">
      <Notice tone="error">{children}</Notice>
      <button type="button" className="btn big" onClick={onRetry}>
        {retry}
      </button>
    </div>
  );
}

/** Live view for one printed sheet: the design over the camera picture, locked to the code. */
export function Live({ projectId, anchorId }: { projectId: string; anchorId: string }) {
  const { t } = useT();
  const loaded = useProject(projectId);
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const session = useRef<Session>(undefined);
  const [running, setRunning] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string>();
  const [lock, setLock] = useState<Lock>('searching');
  const [detail, setDetail] = useState<{ distance?: number; error?: number; holdLeft?: number }>({});
  const [sensors, setSensors] = useState(false);
  const [calibrated, setCalibrated] = useState(() => recall<number>('focal') !== undefined);
  const [wrongCode, setWrongCode] = useState(false);
  const [opacity, setOpacity] = useState(0.55);
  const [layers, setLayers] = useState<ReadonlySet<LayerId>>(() => new Set(LAYERS.map((l) => l.id)));
  const [sheet, setSheet] = useState<'none' | 'controls' | 'results'>('none');
  const [scope, setScope] = useState<Scope>(SCOPES[0] as Scope);
  const [storey, setStorey] = useState<number | 'all'>('all');
  const [stage, setStage] = useState<Stage>();
  const [marks, setMarks] = useState(0);
  const [run, setRun] = useState<CheckRun>();
  const [checkError, setCheckError] = useState<string>();
  const [active, setActive] = useState<number>();
  const [tall, setTall] = useState(false);
  const line = useRef<HTMLParagraphElement>(null);

  const project = loaded.state === 'ready' ? loaded.project : undefined;
  const anchor = project?.anchors.find((a) => a.id === anchorId);

  const stop = useCallback(() => {
    session.current?.stop();
    session.current = undefined;
    setRunning(false);
    setSheet('none');
    setLock('searching');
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

  // When a result arrives, focus moves to its one line, so a screen reader says what came back. The camera keeps running.
  useEffect(() => {
    if (run) line.current?.focus({ preventScroll: true });
  }, [run?.id]);

  const start = async () => {
    if (!project || !anchor || !video.current || !canvas.current || starting) return;
    setError(undefined);
    setStarting(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error(t('This browser cannot use the camera. Open the page in Chrome or Safari, over https.', 'यह ब्राउज़र कैमरा इस्तेमाल नहीं कर सकता। पेज को Chrome या Safari में, https पर खोलें।'));
      // iOS asks for the motion sensors separately, and only from a tap.
      let allowed = typeof DeviceOrientationEvent !== 'undefined';
      const ask = (typeof DeviceOrientationEvent !== 'undefined' ? (DeviceOrientationEvent as unknown as DeviceOrientationWithPermission) : {}).requestPermission;
      if (ask) allowed = (await ask().catch(() => 'denied')) === 'granted';
      setSensors(allowed);
      session.current = await startSession(project, anchor, video.current, canvas.current, allowed, {
        onLock: (l, d) => {
          setLock(l);
          setDetail(d);
        },
        onCalibrated: () => setCalibrated(true),
        onWrongCode: () => setWrongCode(true),
      });
      session.current.setLayers(layers);
      setRunning(true);
    } catch (e) {
      const name = (e as { name?: string }).name;
      setError(
        name === 'NotAllowedError'
          ? t('The camera was not allowed. Allow it in the browser’s site settings, then try again.', 'कैमरे की अनुमति नहीं मिली। ब्राउज़र की साइट सेटिंग में अनुमति दें, फिर दोबारा कोशिश करें।')
          : name === 'NotFoundError'
            ? t('No camera was found on this device.', 'इस डिवाइस में कोई कैमरा नहीं मिला।')
            : e instanceof Error
              ? e.message
              : t('The camera could not be started.', 'कैमरा शुरू नहीं हो सका।'),
      );
    } finally {
      setStarting(false);
    }
  };

  const check = async () => {
    if (!project || !anchor || !session.current || stage) return;
    setCheckError(undefined);
    setRun(undefined);
    setActive(undefined);
    try {
      const cap = session.current.snapshot(scope, storey);
      if (!cap) {
        setCheckError(t('The model is not locked on the code. Point at the code until it says “Locked”, then check.', 'मॉडल कोड पर लॉक नहीं है। “लॉक” आने तक कोड की ओर रखें, फिर जाँचें।'));
        return;
      }
      if (cap.marks.length === 0) {
        setCheckError(t('Nothing in this scope is in view. Turn towards the work, or choose another scope or floor.', 'इस दायरे का कुछ भी नहीं दिख रहा। काम की ओर घूमें, या दूसरा दायरा या मंज़िल चुनें।'));
        return;
      }
      setMarks(cap.marks.length);
      setSheet('results');
      setRun(await sendCheck(cap, { projectId: project.id, anchorId: anchor.id, source: 'live' }, undefined, setStage));
    } catch (e) {
      setCheckError(e instanceof ApiFailure ? e.message : e instanceof Error ? e.message : t('The check failed.', 'जाँच विफल रही।'));
    } finally {
      setStage(undefined);
    }
  };

  if (loaded.state === 'loading') return <p className="page narrow" aria-busy="true">{t('Loading the project…', 'प्रोजेक्ट लोड हो रहा है…')}</p>;
  if (loaded.state === 'error' || !project) return <main className="page narrow"><Notice tone="error">{loaded.state === 'error' ? loaded.message : ''}</Notice></main>;
  if (!anchor) {
    return (
      <main className="page narrow">
        <Notice tone="error">{t(`This project has no sheet called ${anchorId}.`, `इस प्रोजेक्ट में ${anchorId} नाम की कोई शीट नहीं है।`)}</Notice>
        <Link className="btn" to={`/sheets/${project.id}`}>
          {t('See its sheets', 'इसकी शीट देखें')}
        </Link>
      </main>
    );
  }

  const ready = lock === 'locked' || lock === 'held';
  const link = anchorLink(location.origin, project.id, anchor.id);
  const lockText: Record<Lock, string> = {
    searching: t('Point the camera at the code', 'कैमरा कोड की ओर करें'),
    locked: t('Locked', 'लॉक'),
    held: t(`Holding on motion sensors · ${Math.round(detail.holdLeft ?? 0)} s`, `मोशन सेंसर पर टिका है · ${Math.round(detail.holdLeft ?? 0)} से.`),
    lost: t('Lost the code. Point back at it.', 'कोड छूट गया। फिर से उसकी ओर करें।'),
  };

  return (
    <main className={running ? 'live running' : 'live page narrow'}>
      <div className={`live-stage${sheet !== 'none' ? ' sheet-open' : ''}`} hidden={!running}>
        <video ref={video} playsInline muted aria-label={t('Camera view', 'कैमरा दृश्य')} />
        <canvas ref={canvas} aria-hidden="true" />
        <div className="live-top">
          <div className="band">
            <span className="band-prov">{t('Live camera', 'लाइव कैमरा')}</span>
            <span className={`badge lock-${lock}`} role="status">
              <LockGlyph lock={lock} />
              <span>{lockText[lock]}</span>
            </span>
            <button type="button" className="btn ghost-dark band-exit" onClick={stop}>
              {t('Exit', 'बाहर')}
            </button>
            <span className="readout">
              <span className="readout-label">{t('Distance to the code', 'कोड से दूरी')}</span>
              {lock === 'locked' && detail.distance !== undefined ? (
                <span className="readout-value">
                  <span className="readout-num">{(detail.distance * (anchor.kind === 'desk' ? 100 : 1)).toFixed(anchor.kind === 'desk' ? 0 : 1)}</span> <span className="readout-unit">{anchor.kind === 'desk' ? 'cm' : 'm'}</span>
                </span>
              ) : (
                <span className="readout-none">{t('Not read', 'पढ़ा नहीं गया')}</span>
              )}
            </span>
          </div>
          {lock === 'searching' && !calibrated && <p className="tip">{t('First time on this phone: look at the code from the left, then from the right, so the camera can be measured.', 'इस फ़ोन पर पहली बार: कोड को पहले बाईं ओर से, फिर दाईं ओर से देखें, ताकि कैमरे का नाप लिया जा सके।')}</p>}
          {wrongCode && lock !== 'locked' && <p className="tip">{t(`That code belongs to another sheet. This view is for ${anchor.id}.`, `वह कोड किसी और शीट का है। यह दृश्य ${anchor.id} के लिए है।`)}</p>}
        </div>
        <div className="hud bottom" hidden={sheet === 'results' && tall}>
          <button type="button" className="btn ghost-dark" onClick={() => setSheet(sheet === 'controls' ? 'none' : 'controls')} aria-expanded={sheet === 'controls'}>
            {t('View', 'दृश्य')}
          </button>
          <div className="capture">
            <button type="button" className="capture-ring" aria-labelledby="capture-cap" aria-describedby={ready ? undefined : 'capture-why'} aria-disabled={!ready || stage !== undefined || undefined} onClick={check}>
              <span className="capture-core" aria-hidden="true">
                <svg viewBox="0 0 28 28" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="miter" focusable="false">
                  <path d="M3 10V3h7M18 3h7v7M25 18v7h-7M10 25H3v-7" />
                </svg>
              </span>
            </button>
            <span className="capture-cap" id="capture-cap">
              {stage ? t('Checking…', 'जाँच हो रही है…') : t('Check as-built', 'निर्माण की जाँच करें')}
            </span>
            {!ready && !stage && (
              <span className="capture-why" id="capture-why">
                {t('Not ready: wait for “Locked” in the band above.', 'अभी तैयार नहीं: ऊपर की पट्टी में “लॉक” आने तक रुकें।')}
              </span>
            )}
          </div>
          {run ? (
            <button type="button" className="btn ghost-dark" onClick={() => setSheet(sheet === 'results' ? 'none' : 'results')} aria-expanded={sheet === 'results'}>
              {t('Findings', 'नतीजे')}
            </button>
          ) : (
            <span className="hud-gap" aria-hidden="true" />
          )}
        </div>
        {checkError && sheet !== 'results' && (
          <div className="hud note">
            <LiveError retry={t('Check again', 'फिर से जाँचें')} onRetry={check}>
              {checkError}
            </LiveError>
          </div>
        )}
        {sheet === 'controls' && (
          <section className="sheet-panel" aria-label={t('View settings', 'दृश्य की सेटिंग')} onKeyDown={(e) => e.key === 'Escape' && setSheet('none')}>
            <SheetTop onClose={() => setSheet('none')} />
            <label className="field">
              <span>{t('Model strength', 'मॉडल कितना गहरा दिखे')}</span>
              <input
                type="range"
                min={0.15}
                max={1}
                step={0.05}
                value={opacity}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setOpacity(v);
                  session.current?.setOpacity(v);
                  session.current?.setLayers(layers);
                }}
              />
            </label>
            <fieldset className="checks-row">
              <legend>{t('Layers', 'परतें')}</legend>
              {LAYERS.map((l) => (
                <label key={l.id}>
                  <input
                    type="checkbox"
                    checked={layers.has(l.id)}
                    onChange={(e) => {
                      const next = new Set(layers);
                      if (e.target.checked) next.add(l.id);
                      else next.delete(l.id);
                      setLayers(next);
                      session.current?.setLayers(next);
                    }}
                  />
                  {l.label}
                </label>
              ))}
            </fieldset>
            <ScopePicker project={project} scope={scope} storey={storey} onScope={setScope} onStorey={setStorey} />
            <p className="fine">
              {sensors ? t('Motion sensors on: the model holds still and stays level when the code leaves the view.', 'मोशन सेंसर चालू: कोड नज़र से हटने पर भी मॉडल स्थिर और समतल रहता है।') : t('Motion sensors off: the model shows only while the code is in view.', 'मोशन सेंसर बंद: मॉडल तभी दिखता है जब कोड नज़र में हो।')}{' '}
              {calibrated ? t('Camera measured.', 'कैमरे का नाप लिया जा चुका है।') : ''}
            </p>
            {calibrated && (
              <button
                type="button"
                className="link"
                onClick={() => {
                  forget('focal');
                  setCalibrated(false);
                  stop();
                }}
              >
                {t('Measure the camera again', 'कैमरे का नाप दोबारा लें')}
              </button>
            )}
          </section>
        )}
        {sheet === 'results' && (
          <section className={`sheet-panel results${tall ? ' tall' : ''}`} aria-label={t('Findings', 'नतीजे')} onKeyDown={(e) => e.key === 'Escape' && setSheet('none')}>
            <SheetTop tall={tall} onTall={() => setTall((v) => !v)} onClose={() => setSheet('none')} />
            {stage && stage !== 'done' && <Progress stage={stage} marks={marks} />}
            {checkError && (
              <LiveError retry={t('Check again', 'फिर से जाँचें')} onRetry={check}>
                {checkError}
              </LiveError>
            )}
            {run && (
              <>
                {run.mode === 'standin' && <StandInResultStamp />}
                <StatStrip run={run} />
                <p className="sheet-line" ref={line} tabIndex={-1}>
                  {sheetLine(run, t)}
                </p>
                <Findings run={run} onRun={setRun} active={active} onActive={setActive} onlyOpen />
                <Link className="btn ghost" to={`/checks/${run.id}`}>
                  {t('Open in Checks, with the pictures', '“जाँचें” में तस्वीरों के साथ खोलें')}
                </Link>
              </>
            )}
          </section>
        )}
      </div>

      {!running && (
        <>
          <p className="fine">
            <Link to={`/model/${project.id}`}>{project.name}</Link> ›
          </p>
          <h1>{anchor.label}</h1>
          <p>{anchor.where}</p>
          {anchor.kind === 'desk' ? (
            <p>{t('Lay the printed desk sheet flat on a table. The building stands on it at 1:100.', 'छपी हुई डेस्क शीट को मेज़ पर सपाट रखें। इमारत उस पर 1:100 में खड़ी दिखेगी।')}</p>
          ) : (
            <p>{t('Stand about 1 m from the sheet and point the camera at its code. When it says “Locked”, step back and look around: the design stays on the building.', 'शीट से क़रीब 1 मीटर दूर खड़े होकर कैमरा उसके कोड की ओर करें। “लॉक” आने पर पीछे हटें और चारों ओर देखें: डिज़ाइन इमारत पर टिका रहेगा।')}</p>
          )}
          {project.id === DEMO_PROJECT_ID && (
            <Notice tone="warn">{t('The demo block is not built where you are standing, so a check here will find everything “not built”. To see a real check, use the virtual site.', 'डेमो ब्लॉक वहाँ बना नहीं है जहाँ आप खड़े हैं, इसलिए यहाँ की जाँच में सब कुछ “नहीं बना” आएगा। असली जाँच देखने के लिए नक़ली साइट इस्तेमाल करें।')}</Notice>
          )}
          {error && <Notice tone="error">{error}</Notice>}
          <div className="actions">
            <button type="button" className="btn big" onClick={start} disabled={starting}>
              {starting ? t('Starting…', 'शुरू हो रहा है…') : error ? t('Try again', 'फिर कोशिश करें') : t('Start camera', 'कैमरा शुरू करें')}
            </button>
            <Link className="btn big ghost" to={`/sheets/${project.id}`}>
              {t('Print this sheet', 'यह शीट छापें')}
            </Link>
            {project.id === DEMO_PROJECT_ID && (
              <Link className="btn big ghost" to="/site">
                {t('Virtual site', 'नक़ली साइट')}
              </Link>
            )}
          </div>
          <section className="handoff">
            <QrCode text={link} label={t('QR code of this page', 'इस पेज का QR कोड')} className="handoff-code" />
            <div>
              <h2>{t('On a laptop?', 'लैपटॉप पर हैं?')}</h2>
              <p>{t('Scan this with your phone’s camera to open the same view there. The camera view never leaves the phone; only the one frame you send for a check is uploaded.', 'यही दृश्य फ़ोन पर खोलने के लिए इसे फ़ोन के कैमरे से स्कैन करें। कैमरा दृश्य फ़ोन से बाहर नहीं जाता; सिर्फ़ जाँच के लिए भेजा गया एक फ़्रेम अपलोड होता है।')}</p>
            </div>
          </section>
        </>
      )}
    </main>
  );
}
