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
import { rememberJob, useProject } from '../../lib/project';
import { navigate, paths, useQuery } from '../../lib/router';
import { recall } from '../../lib/session';
import { FailureState, Key, LoadingState, NotFoundState, Notice, Sheet, StateMessage, StatePage, TitleBlock, useWide } from '../kit';
import { CamView, CheckKey, useKeyReady } from '../capture/CamView';
import type { CodeTicksHandle } from '../capture/CodeTicks';
import { codeBoxInView, codeCornersInModel } from '../capture/codeBox';
import { useNoModel } from '../capture/hooks';
import { type Lock, type LiveSession, type LockDetail, startLiveSession } from '../capture/session';
import { StartField, StartHead, StartPanel } from '../capture/SheetStart';
import { centreOf } from '../capture/ticks';
import { CAP, problemWords, tell, type Line, type T } from '../capture/words';
import { sheetRoom, showsPrint, useLanguageSettled } from './arrival';
import { jobWords } from '../start/jobs';
import { coverPoint, floorElements, livePlace, tagAim, tagsOf } from './live';
import { unitApi } from './unitApi';
import '../capture/cam.css';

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
  const job = loaded.state === 'ready' ? loaded.project : undefined;
  // A page a scan lands on notes the job on this phone, so the start page can offer it.
  useEffect(() => {
    if (job !== undefined) rememberJob({ id: job.id, name: job.name });
  }, [job?.id, job?.name]);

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
        <StateMessage alert lang="en" what={loaded.message} action={<Key to={paths.home}>{w(WORDS.goToStart)}</Key>} />
      </StatePage>
    );
  }
  const anchor = loaded.project.anchors.find((a) => a.id === anchorId);
  // The structure sheets open at /a/:project/:anchor; a sheet that is not a floor has no planned units to show.
  if (!anchor) {
    return (
      <StatePage project={plain(loaded.project.name)}>
        <StateMessage what={tell(t, CAP.noSheet, { id: anchorId })} action={<Key to={paths.sheets(loaded.project.id)}>{tell(t, CAP.seeSheets)}</Key>} />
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
  const wide = useWide();
  const settled = useLanguageSettled();
  const query = useQuery();
  const noModel = useNoModel();
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const ticks = useRef<CodeTicksHandle>(null);
  const stage = useRef<HTMLDivElement>(null);
  const session = useRef<LiveSession>(undefined);
  const alive = useRef(true);
  const busy = useRef(false);
  const tagButtons = useRef(new Map<string, HTMLButtonElement>());
  const tagAims = useRef(new Map<string, [number, number]>());
  const placeKey = useRef('');
  const dotAt = useRef(0);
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
  const [seen, setSeen] = useState<[boolean, boolean]>([false, false]);
  const [dot, setDot] = useState<[number, number]>();

  const tags = useMemo(() => tagsOf(project, anchor), [project, anchor]);
  const elements = useMemo(() => floorElements(project, anchor), [project, anchor]);
  const corners = useMemo(() => codeCornersInModel(anchor, project), [anchor, project]);
  const keyReady = useKeyReady(lock, calibrated);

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
    if (recall<number>('focal') === undefined) setSeen([false, false]);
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
      const el = stage.current;
      const width = video.current?.videoWidth ?? 0;
      const height = video.current?.videoHeight ?? 0;
      const shown = (now === 'locked' || now === 'held') && el !== null && width > 0 && height > 0 && el.clientWidth > 0;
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
            const at = coverPoint(aim[0], aim[1], { width, height }, { width: el.clientWidth, height: el.clientHeight });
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
      const view = { width: el?.clientWidth ?? 0, height: el?.clientHeight ?? 0 };
      const box = (now === 'locked' || now === 'held') && width > 0 ? codeBoxInView(camera, corners, { width, height }, view) : undefined;
      ticks.current?.place(box, view);
      // The first-time sight line ends on the dot: four updates a second, not one a frame.
      if (performance.now() - dotAt.current > 250) {
        dotAt.current = performance.now();
        setDot(box ? centreOf(box) : undefined);
      }
    },
    [tags, corners],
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
        onStations: setSeen,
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

  const room = sheetRoom(anchor, lang) ?? w(UNIT_WORDS.unitCheck);

  // What stands under the centre mark, said only while the lock is current, and heard rather than seen.
  let underMark: string | undefined;
  if (lock === 'locked' && place) {
    const words = placeWords(place);
    const line = place.status === 'placed' ? (words.short ?? words.line) : words.reason;
    if (line) underMark = w(line);
  }

  const link = anchorLink(location.origin, project.id, anchor.id);

  const foot = on ? (
    <TitleBlock back={stop} title={room} sub={jobWords(project, lang).name} mark={anchor.id} markName={t(`Sheet ${anchor.id}`, `शीट ${anchor.id}`)}>
      <CheckKey ready={keyReady && !sending} onCheck={() => void send({ aimAt: 'unit' })} />
    </TitleBlock>
  ) : (
    <TitleBlock back={paths.home} title={jobWords(project, lang).name}>
      <Key kind={wide ? 'paper' : 'ink'} pictogram="camera" onClick={start} disabled={starting}>
        {refusal ? w(WORDS.tryAgain) : tell(t, CAP.start)}
      </Key>
    </TitleBlock>
  );

  const wrong =
    wrongCode && (lock === 'searching' || lock === 'lost') ? (
      <Notice className="cam-note" alert>
        {tell(t, CAP.wrongCode, { id: anchor.id })}
      </Notice>
    ) : null;

  const failure: ReactNode = stopped ? <Stopping stopped={stopped} onAgain={() => setStopped(undefined)} /> : null;

  const tagButtonsList = tags.map((tag) => (
    <button
      key={tag.padId}
      type="button"
      className="cam-tag"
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
  ));

  return (
    <Sheet
      title={on ? t(`Camera, ${anchor.id}`, `कैमरा, ${anchor.id}`) : `${anchor.id}, ${room}`}
      {...(on ? { h1: t(`Camera, sheet ${anchor.id}`, `कैमरा, शीट ${anchor.id}`) } : {})}
      className={on ? 's6c' : 's6'}
      ready={settled}
      {...(on ? {} : { head: <StartHead anchor={anchor} /> })}
      field={
        <>
          <CamView
            video={video}
            canvas={canvas}
            stage={stage}
            ticks={ticks}
            on={on}
            lock={lock}
            calibrated={calibrated}
            seen={seen}
            {...(dot ? { dot } : {})}
            waiting={sending}
            {...(underMark ? { note: underMark } : {})}
          >
            {tagButtonsList}
            {wrong}
            {failure ? <div className="cam-fail">{failure}</div> : null}
          </CamView>
          {on ? null : (
            <StartField
              project={project}
              anchor={anchor}
              link={link}
              calibrated={calibrated}
              wide={wide}
              print={showsPrint(query, wide)}
              {...(refusal ? { refusal } : {})}
              noModel={noModel}
            />
          )}
        </>
      }
      {...(on ? {} : { panel: <StartPanel link={link} /> })}
      foot={foot}
    />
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
        action={<Key onClick={onAgain}>{w(WORDS.tryAgain)}</Key>}
      />
    );
  }
  const { failure } = stopped;
  if (!(failure instanceof ApiFailure)) throw failure;
  // The request was made and no answer came back, or the server failed on it: it may have arrived.
  if (failure.status === 0 || failure.code === 'offline') {
    return <StateMessage alert what={w(WORDS.offline)} todo={w(WORDS.offlineDo)} action={<Key onClick={onAgain}>{w(WORDS.tryAgain)}</Key>} />;
  }
  if (failure.status >= 500) {
    return <StateMessage alert lang="en" what={failure.message} action={<Key onClick={onAgain}>{w(WORDS.tryAgain)}</Key>} />;
  }
  return <FailureState failure={failure} onRetry={onAgain} />;
}
