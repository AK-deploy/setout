import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SCOPES, type Scope } from '../../../shared/check/marks';
import { CameraRefused, type CameraRefusal, type CheckProblem, cameraRefusal, problemOf } from '../check/problem';
import { sendCheck } from '../check/run';
import { useT } from '../lib/i18n';
import { rememberJob, useProject } from '../lib/project';
import { navigate, paths, useQuery, withQuery } from '../lib/router';
import { recall } from '../lib/session';
import { anchorLink } from '../../../shared/qr/link';
import { WORDS } from '../../../shared/words';
import { Key, LoadingState, Notice, Sheet, StatePage, StateMessage, TitleBlock, useWide } from './kit';
import { CamView, CheckKey, useKeyReady } from './capture/CamView';
import { type CodeTicksHandle } from './capture/CodeTicks';
import { codeBoxInView, codeCornersInModel } from './capture/codeBox';
import { PhotoCheck } from './capture/PhotoCheck';
import { ScopeFields } from './capture/Scope';
import { StartField, StartHead, StartPanel } from './capture/SheetStart';
import { type Lock, type LiveSession, type LockDetail, startLiveSession } from './capture/session';
import { centreOf } from './capture/ticks';
import { ProblemBody, ProblemFoot } from './capture/ProblemBody';
import { WaitBand, waitWhat } from './capture/WaitBand';
import { useCheckTimes, useNoModel } from './capture/hooks';
import { CAP, sheetLine, tell } from './capture/words';
import { rememberJustMade } from './result';
import { useLanguageSettled } from './unit/arrival';
import { jobWords } from './start/jobs';
import './capture/cam.css';

interface DeviceOrientationWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

type Phase = { at: 'before' } | { at: 'camera' } | { at: 'waiting'; startedAt: number; marks: number; still: string } | { at: 'problem'; problem: CheckProblem };

/** Live view for one printed sheet: the design over the camera picture, locked to the code. */
export function Live({ projectId, anchorId }: { projectId: string; anchorId: string }) {
  const { t, w, lang } = useT();
  const query = useQuery();
  const loaded = useProject(projectId);
  const wide = useWide();
  const settled = useLanguageSettled();
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const session = useRef<LiveSession>(undefined);
  const stopper = useRef<AbortController>(undefined);
  const alive = useRef(true);
  const ticks = useRef<CodeTicksHandle>(null);
  const stage = useRef<HTMLDivElement>(null);
  const dotAt = useRef(0);
  const [phase, setPhase] = useState<Phase>({ at: 'before' });
  const [refusal, setRefusal] = useState<CameraRefusal>();
  const [starting, setStarting] = useState(false);
  const [lock, setLock] = useState<Lock>('searching');
  const [detail, setDetail] = useState<LockDetail>({});
  const [calibrated, setCalibrated] = useState(() => recall<number>('focal') !== undefined);
  const [wrongCode, setWrongCode] = useState(false);
  const [seen, setSeen] = useState<[boolean, boolean]>([false, false]);
  const [dot, setDot] = useState<[number, number]>();
  const [scope, setScope] = useState<Scope>(SCOPES[0] as Scope);
  const [storey, setStorey] = useState<number | 'all'>('all');
  const times = useCheckTimes();
  const noModel = useNoModel();

  const project = loaded.state === 'ready' ? loaded.project : undefined;
  const anchor = project?.anchors.find((a) => a.id === anchorId);
  const corners = useMemo(() => (project && anchor ? codeCornersInModel(anchor, project) : undefined), [project, anchor]);
  const keyReady = useKeyReady(lock, calibrated);

  // A page a scan lands on counts as the job being opened on this phone.
  useEffect(() => {
    if (project !== undefined) rememberJob({ id: project.id, name: project.name });
  }, [project?.id, project?.name]);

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
    if (recall('focal') === undefined) setSeen([false, false]);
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
      session.current = await startLiveSession({
        project,
        anchor,
        video: video.current,
        canvas: canvas.current,
        sensorsAllowed: allowed,
        onLock: (l, d) => {
          setLock(l);
          setDetail(d);
        },
        onCalibrated: setCalibrated,
        onStations: setSeen,
        onRender: (camera, now) => {
          const width = video.current?.videoWidth ?? 0;
          const height = video.current?.videoHeight ?? 0;
          const view = { width: stage.current?.clientWidth ?? 0, height: stage.current?.clientHeight ?? 0 };
          const box = (now === 'locked' || now === 'held') && width > 0 && corners ? codeBoxInView(camera, corners, { width, height }, view) : undefined;
          ticks.current?.place(box, view);
          if (performance.now() - dotAt.current > 250) {
            dotAt.current = performance.now();
            setDot(box ? centreOf(box) : undefined);
          }
        },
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
        <StateMessage alert lang="en" what={loaded.state === 'error' ? loaded.message : ''} action={<Key to={paths.home}>{w(WORDS.goToStart)}</Key>} />
      </StatePage>
    );
  }
  if (!anchor) {
    return (
      <StatePage project={project.name}>
        <StateMessage what={tell(t, CAP.noSheet, { id: anchorId })} action={<Key to={paths.sheets(project.id)}>{tell(t, CAP.seeSheets)}</Key>} />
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
  const view = sheetLine(anchor, lang);
  const link = anchorLink(location.origin, project.id, anchor.id);

  const title = phase.at === 'before' ? tell(t, CAP.start) : phase.at === 'camera' ? view : phase.at === 'waiting' ? tell(t, CAP.running) : tell(t, CAP.failed);

  let foot;
  if (phase.at === 'before') {
    foot = (
      <TitleBlock back={paths.home} title={jobWords(project, lang).name}>
        <Key to={withQuery(paths.live(project.id, anchor.id), { photo: 1 })}>{tell(t, CAP.uploadHead)}</Key>
        <Key kind={wide ? 'paper' : 'ink'} onClick={start} disabled={starting}>
          {refusal ? w(WORDS.tryAgain) : tell(t, CAP.start)}
        </Key>
      </TitleBlock>
    );
  } else if (phase.at === 'camera') {
    foot = (
      <TitleBlock back={stop} title={view} sub={jobWords(project, lang).name} mark={anchor.id} markName={t(`Sheet ${anchor.id}`, `शीट ${anchor.id}`)}>
        <CheckKey ready={keyReady} onCheck={check} />
      </TitleBlock>
    );
  } else if (phase.at === 'waiting') {
    foot = <WaitBand what={waitWhat(phase.marks, t)} startedAt={phase.startedAt} {...(times ? { times } : {})} onStop={() => stopper.current?.abort()} />;
  } else {
    foot = <ProblemFoot problem={phase.problem} at="live" onMain={() => setPhase(session.current ? { at: 'camera' } : { at: 'before' })} />;
  }

  const field = (
    <>
      <CamView
        video={video}
        canvas={canvas}
        stage={stage}
        ticks={ticks}
        on={live}
        lock={lock}
        calibrated={calibrated}
        seen={seen}
        {...(dot ? { dot } : {})}
        waiting={phase.at === 'waiting'}
        {...(phase.at === 'waiting' ? { still: phase.still } : {})}
      >
        {phase.at === 'camera' ? (
          <div className="cam-scope">
            <ScopeFields project={project} scope={scope} storey={storey} onScope={setScope} onStorey={setStorey} />
          </div>
        ) : null}
        {wrongCode && (lock === 'searching' || lock === 'lost') ? (
          <Notice className="cam-note" alert>
            {tell(t, CAP.wrongCode, { id: anchor.id })}
          </Notice>
        ) : null}
      </CamView>
      {phase.at === 'before' ? (
        <StartField
          project={project}
          anchor={anchor}
          link={link}
          calibrated={calibrated}
          wide={wide}
          print={false}
          {...(refusal ? { refusal } : {})}
          noModel={noModel}
          onStation={(id) => navigate(paths.live(project.id, id))}
        />
      ) : null}
      {phase.at === 'problem' ? <ProblemBody problem={phase.problem} at="live" /> : null}
    </>
  );

  return (
    <Sheet
      title={title}
      {...(live ? { h1: t(`Camera, sheet ${anchor.id}`, `कैमरा, शीट ${anchor.id}`) } : {})}
      className={live ? 's6c' : 's6'}
      ready={settled}
      {...(phase.at === 'before' ? { head: <StartHead anchor={anchor} /> } : {})}
      field={field}
      {...(phase.at === 'before' ? { panel: <StartPanel link={link} /> } : {})}
      foot={foot}
    />
  );
}
