import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { anchorLink } from '../../../../shared/qr/link';
import type { Place } from '../../../../shared/place/place';
import { placeWords } from '../../../../shared/place/words';
import type { Anchor, Project } from '../../../../shared/types';
import { UNIT_WORDS } from '../../../../shared/unit/words';
import { WORDS, plain } from '../../../../shared/words';
import { CameraRefused, type CameraRefusal, type Unsent, cameraRefusal } from '../../check/problem';
import { ApiFailure } from '../../lib/api';
import { useT } from '../../lib/i18n';
import { useProject } from '../../lib/project';
import { navigate, paths } from '../../lib/router';
import { forget, recall } from '../../lib/session';
import { Button, CaptionBand, FailureState, FootBand, Header, LoadingState, NotFoundState, PhonePage, StateMessage, StatePage, TextButton, useFrame } from '../kit';
import type { Lock } from '../capture/LiveBand';
import { LiveStart } from '../capture/LiveStart';
import { type LiveSession, type LockDetail, startLiveSession } from '../capture/session';
import { useNoModel } from '../capture/hooks';
import { CAP, problemWords, sheetLine, tell, type Line, type T } from '../capture/words';
import { coverPoint, floorElements, livePlace, tagAim, tagsOf } from './live';
import { unitApi } from './unitApi';
import './unit.css';

interface DeviceOrientationWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

/** What stopped a capture: nothing left the phone (no still), or the request was made and failed. */
type Stopped = { kind: 'unsent'; reason: Unsent } | { kind: 'api'; failure: unknown };

/** A line as text, and the language mark it needs: a sentence that exists in English only is marked. */
function said(line: Line, t: T): { text: string; lang?: 'en' } {
  return 'en' in line ? { text: line.en, lang: 'en' } : { text: tell(t, line.pair, line.vars) };
}

/**
 * `/units/:project/:anchor`: the planned units of one floor over the camera. The pads and the units planned on them
 * stand over the picture as outlines with their tags, the centre mark is the aim, and one capture goes to the server,
 * which places it from the still and opens the check.
 */
export function UnitsLive({ projectId, anchorId }: { projectId: string; anchorId: string }) {
  const { t, w } = useT();
  const loaded = useProject(projectId);

  if (loaded.state === 'loading') {
    return (
      <StatePage>
        <LoadingState />
      </StatePage>
    );
  }
  if (loaded.state === 'error') {
    return (
      <StatePage>
        <StateMessage alert lang="en" what={loaded.message} action={<Button kind="paper" to={paths.home}>{w(WORDS.goToStart)}</Button>} />
      </StatePage>
    );
  }
  const anchor = loaded.project.anchors.find((a) => a.id === anchorId);
  // The structure sheets open at /a/:project/:anchor; a sheet that is not a floor has no planned units to show.
  if (!anchor) {
    return (
      <StatePage project={plain(loaded.project.name)}>
        <StateMessage what={tell(t, CAP.noSheet, { id: anchorId })} action={<Button kind="paper" to={paths.sheets(loaded.project.id)}>{tell(t, CAP.seeSheets)}</Button>} />
      </StatePage>
    );
  }
  if (!anchor.floor) {
    return (
      <StatePage project={plain(loaded.project.name)}>
        <NotFoundState />
      </StatePage>
    );
  }
  return <UnitsCamera project={loaded.project} anchor={anchor} />;
}

function UnitsCamera({ project, anchor }: { project: Project; anchor: Anchor }) {
  const { t, w, lang } = useT();
  const frame = useFrame();
  const noModel = useNoModel();
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const pic = useRef<HTMLDivElement>(null);
  const session = useRef<LiveSession>(undefined);
  const alive = useRef(true);
  const busy = useRef(false);
  const tagButtons = useRef(new Map<string, HTMLButtonElement>());
  const tagAims = useRef(new Map<string, [number, number]>());
  const placeKey = useRef('');
  const [on, setOn] = useState(false);
  const [starting, setStarting] = useState(false);
  const [refusal, setRefusal] = useState<CameraRefusal>();
  const [lock, setLock] = useState<Lock>('searching');
  const [detail, setDetail] = useState<LockDetail>({});
  const [calibrated, setCalibrated] = useState(() => recall<number>('focal') !== undefined);
  const [wrongCode, setWrongCode] = useState(false);
  const [place, setPlace] = useState<Place>();
  const [sending, setSending] = useState(false);
  const [stopped, setStopped] = useState<Stopped>();

  const tags = useMemo(() => tagsOf(project, anchor), [project, anchor]);
  const elements = useMemo(() => floorElements(project, anchor), [project, anchor]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const stop = useCallback(() => {
    session.current?.stop();
    session.current = undefined;
    setLock('searching');
    setPlace(undefined);
    placeKey.current = '';
    setOn(false);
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

  /** Once per animation frame, also while the pose is held: each tag goes to where its unit's top stands in the picture. */
  const onRender = useCallback(
    (camera: THREE.PerspectiveCamera, now: Lock) => {
      const stage = pic.current;
      const width = video.current?.videoWidth ?? 0;
      const height = video.current?.videoHeight ?? 0;
      const shown = (now === 'locked' || now === 'held') && stage !== null && width > 0 && height > 0 && stage.clientWidth > 0;
      const point = new THREE.Vector3();
      for (const tag of tags) {
        const button = tagButtons.current.get(tag.padId);
        if (!button) continue;
        let spot: { x: number; y: number } | undefined;
        if (shown) {
          point.set(tag.top[0], tag.top[1], tag.top[2]);
          const behind = point.clone().applyMatrix4(camera.matrixWorldInverse).z >= 0;
          point.project(camera);
          const aim = tagAim({ x: ((point.x + 1) / 2) * width, y: ((1 - point.y) / 2) * height, behind }, width, height);
          if (aim && Math.abs(point.x) <= 1 && Math.abs(point.y) <= 1) {
            const at = coverPoint(aim[0], aim[1], { width, height }, { width: stage.clientWidth, height: stage.clientHeight });
            if (at.inside) {
              tagAims.current.set(tag.padId, aim);
              spot = at;
            }
          }
        }
        if (spot) {
          button.style.left = `${spot.x}px`;
          button.style.top = `${spot.y}px`;
          button.hidden = false;
        } else {
          button.hidden = true;
          tagAims.current.delete(tag.padId);
        }
      }
    },
    [tags],
  );

  const start = async () => {
    if (starting || !video.current || !canvas.current) return;
    setRefusal(undefined);
    setStarting(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new CameraRefused('unsupported');
      // iOS asks for the motion sensors separately, and only from a tap.
      let allowed = typeof DeviceOrientationEvent !== 'undefined';
      const ask = (typeof DeviceOrientationEvent !== 'undefined' ? (DeviceOrientationEvent as unknown as DeviceOrientationWithPermission) : {}).requestPermission;
      if (ask) allowed = (await ask().catch(() => 'denied')) === 'granted';
      const started = await startLiveSession({
        project,
        anchor,
        video: video.current,
        canvas: canvas.current,
        sensorsAllowed: allowed,
        resolution: { width: 3840, height: 2160 },
        elements,
        onFrame: (solved) => {
          // The place under the centre mark is worked out by the server's own rule; it is told only when it changes.
          const here = livePlace(project, anchor, solved);
          const key = JSON.stringify(here);
          if (key === placeKey.current) return;
          placeKey.current = key;
          if (alive.current) setPlace(here);
        },
        onRender,
        onLock: (l, d) => {
          setLock(l);
          setDetail(d);
        },
        onCalibrated: setCalibrated,
        onWrongCode: () => setWrongCode(true),
      });
      if (!alive.current) {
        started.stop();
        return;
      }
      session.current = started;
      setOn(true);
    } catch (e) {
      setRefusal(cameraRefusal(e));
    } finally {
      setStarting(false);
    }
  };

  /** One still goes to the server; its check opens. Nothing is shown as a place or an answer before the server gives it. */
  const send = async (meta: { aimAt: 'unit' } | { aimAt: 'pad'; aim: [number, number] }) => {
    const live = session.current;
    if (!live || busy.current) return;
    busy.current = true;
    setSending(true);
    setStopped(undefined);
    try {
      if (!live.frame()) {
        setStopped({ kind: 'unsent', reason: 'not_locked' });
        return;
      }
      const still = await live.still();
      if (!still) {
        setStopped({ kind: 'unsent', reason: 'cannot_encode' });
        return;
      }
      const check = await unitApi.check(still, { projectId: project.id, anchorId: anchor.id, ...meta });
      if (alive.current) navigate(paths.unit(check.id));
    } catch (e) {
      if (alive.current) setStopped({ kind: 'api', failure: e });
    } finally {
      busy.current = false;
      if (alive.current) setSending(false);
    }
  };

  const ready = lock === 'locked' || lock === 'held';
  const room = anchor.floor?.room;
  const view = sheetLine(anchor, lang);
  const word = lock === 'searching' ? CAP.search : lock === 'locked' ? CAP.locked : lock === 'held' ? CAP.held : CAP.lost;
  const heldLeft = Math.round(detail.holdLeft ?? 0);

  // What stands under the centre mark, said only while the lock is current; a place that cannot be stated says why.
  let underMark: string | undefined;
  if (lock === 'locked' && place) {
    const words = placeWords(place);
    const line = place.status === 'placed' ? (words.short ?? words.line) : words.reason;
    if (line) underMark = w(line);
  }
  if (wrongCode && (lock === 'searching' || lock === 'lost')) underMark = tell(t, CAP.wrongCode, { id: anchor.id });

  let foot: ReactNode;
  if (!on) {
    foot = <FootBand layout="stack" main={<Button onClick={start} blocked={starting} sub={starting ? tell(t, CAP.starting) : undefined}>{refusal ? w(WORDS.tryAgain) : tell(t, CAP.start)}</Button>} />;
  } else {
    foot = (
      <FootBand
        className="un-band"
        main={
          ready && !sending ? (
            <Button onClick={() => void send({ aimAt: 'unit' })}>{w(UNIT_WORDS.checkThisUnit)}</Button>
          ) : (
            <Button kind="alt" blocked sub={sending ? w(WORDS.loading) : tell(t, CAP.lockFirst)}>
              {w(UNIT_WORDS.checkThisUnit)}
            </Button>
          )
        }
      >
        {project.sample ? <CaptionBand lines={[w(WORDS.sample)]} /> : null}
        <div className="cap-top">
          <p className="un-word" role="status" data-lock={lock}>
            {tell(t, word, { s: heldLeft })}
          </p>
          <TextButton className="cap-link" onClick={stop}>
            {tell(t, CAP.stop)}
          </TextButton>
        </div>
        <p className="un-sub">{underMark ?? ''}</p>
      </FootBand>
    );
  }

  let failure: ReactNode;
  if (stopped) failure = <Stopping stopped={stopped} onAgain={() => setStopped(undefined)} />;

  return (
    <PhonePage
      title={w(UNIT_WORDS.checkThisUnit)}
      {...(on ? { className: 'un-live' } : {})}
      header={<Header project={plain(project.name)} place={room ?? w(UNIT_WORDS.unitCheck)} />}
      foot={foot}
    >
      <div className="pic" ref={pic} hidden={!on}>
        <video ref={video} playsInline muted aria-label={tell(t, CAP.cameraAltDesign, { view })} />
        <canvas ref={canvas} aria-hidden="true" />
        {tags.map((tag) => (
          <button
            key={tag.padId}
            type="button"
            className="un-tag"
            data-pad={tag.padId}
            hidden
            ref={(el) => {
              if (el) tagButtons.current.set(tag.padId, el);
              else tagButtons.current.delete(tag.padId);
            }}
            onClick={() => {
              const aim = tagAims.current.get(tag.padId);
              if (aim) void send({ aimAt: 'pad', aim });
            }}
          >
            {tag.label}
          </button>
        ))}
        <div className="un-aim" aria-hidden="true" />
        {failure ? <div className="un-fail">{failure}</div> : null}
      </div>
      {on ? null : (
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
          link={anchorLink(location.origin, project.id, anchor.id)}
        />
      )}
    </PhonePage>
  );
}

/**
 * Why a capture gave no check. A request that may already have left the phone is not told as "nothing was sent":
 * only a refusal (a 4xx) and a still that was never made are.
 */
function Stopping({ stopped, onAgain }: { stopped: Stopped; onAgain: () => void }) {
  const { t, w } = useT();
  if (stopped.kind === 'unsent') {
    const words = problemWords(stopped, 'live');
    const head = said(words.head, t);
    const todo = words.todo.map((line) => said(line, t));
    return (
      <StateMessage
        alert
        lang={head.lang}
        what={head.text}
        todo={todo.length > 0 ? todo.map((line, i) => <span key={i} lang={line.lang}>{line.text} </span>) : undefined}
        action={<Button kind="paper" onClick={onAgain}>{w(WORDS.tryAgain)}</Button>}
      />
    );
  }
  const { failure } = stopped;
  if (!(failure instanceof ApiFailure)) throw failure;
  // The request was made and no answer came back, or the server failed on it: it may have arrived.
  if (failure.status === 0 || failure.code === 'offline') {
    return <StateMessage alert what={w(WORDS.offline)} todo={w(WORDS.offlineDo)} action={<Button kind="paper" onClick={onAgain}>{w(WORDS.tryAgain)}</Button>} />;
  }
  if (failure.status >= 500) {
    return <StateMessage alert lang="en" what={failure.message} action={<Button kind="paper" onClick={onAgain}>{w(WORDS.tryAgain)}</Button>} />;
  }
  return <FailureState failure={failure} onRetry={onAgain} />;
}
