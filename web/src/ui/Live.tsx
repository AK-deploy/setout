import { useCallback, useEffect, useRef, useState } from 'react';
import { SCOPES, type Scope } from '../../../shared/check/marks';
import { CameraRefused, type CameraRefusal, type CheckProblem, cameraRefusal, problemOf } from '../check/problem';
import { sendCheck } from '../check/run';
import { useT } from '../lib/i18n';
import { useProject } from '../lib/project';
import { navigate, paths, useQuery, withQuery } from '../lib/router';
import { forget, recall, remember } from '../lib/session';
import { anchorLink } from '../../../shared/qr/link';
import { WORDS } from '../../../shared/words';
import { Button, FootBand, Header, LoadingState, PhonePage, StatePage, StateMessage, useFrame } from './kit';
import { LiveBand, type Lock } from './capture/LiveBand';
import { LiveStart } from './capture/LiveStart';
import { PhotoCheck } from './capture/PhotoCheck';
import { ScopeFields } from './capture/Scope';
import { type LiveSession, type LockDetail, startLiveSession } from './capture/session';
import { ProblemBody, ProblemFoot } from './capture/ProblemBody';
import { WaitBand, waitWhat } from './capture/WaitBand';
import { useCheckTimes, useNoModel } from './capture/hooks';
import { CAP, scopeLine, sheetLine, tell } from './capture/words';
import { rememberJustMade } from './result';

interface DeviceOrientationWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>;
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
  const session = useRef<LiveSession>(undefined);
  const stopper = useRef<AbortController>(undefined);
  const alive = useRef(true);
  const [phase, setPhase] = useState<Phase>({ at: 'before' });
  const [refusal, setRefusal] = useState<CameraRefusal>();
  const [options, setOptions] = useState(false);
  const [starting, setStarting] = useState(false);
  const [lock, setLock] = useState<Lock>('searching');
  const [detail, setDetail] = useState<LockDetail>({});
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
