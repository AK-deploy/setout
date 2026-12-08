import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { BRAND } from '../../../shared/brand';
import { SCOPES, type Scope } from '../../../shared/check/marks';
import { DEMO_DEFECTS } from '../../../shared/demo';
import { WORDS } from '../../../shared/words';
import { type CheckProblem, problemOf } from '../check/problem';
import { sendCheck } from '../check/run';
import { scoreCheck } from '../check/score';
import { useT } from '../lib/i18n';
import { getDemo } from '../lib/project';
import { navigate, paths } from '../lib/router';
import { limitLines, PictureCaption } from './draw';
import { Answer, Button, Field, FootBand, Header, Notice, PhonePage, StateMessage, TextButton, WidePage, useFrame } from './kit';
import { rememberJustMade } from './result';
import { useCheckTimes, useNoModel } from './capture/hooks';
import { ProblemBody, ProblemFoot } from './capture/ProblemBody';
import { ScopeFields, ScopeLine } from './capture/Scope';
import { SiteView, type SiteLook, type SiteViewHandle } from './capture/SiteView';
import { WaitBand, WaitLines, waitWhat } from './capture/WaitBand';
import { CAP, scopeLine, sheetLine, tell } from './capture/words';
import './capture/capture.css';

type Phase = { at: 'looking' } | { at: 'waiting'; startedAt: number; marks: number } | { at: 'problem'; problem: CheckProblem };

/**
 * The simulated as-built site: stand on a spot, look round, and run a real check against the drawings. A finished check is
 * the result page's (/checks/:id); this page hands over the score of the check, which only this page can compute.
 */
export function VirtualSite() {
  const { t, w, lang } = useT();
  const frame = useFrame();
  const id = useId();
  const project = getDemo();
  const spots = useMemo(() => project.anchors.filter((a) => a.kind === 'upright'), [project]);
  const site = useRef<SiteViewHandle>(null);
  const look = useRef<SiteLook>(undefined);
  const stopper = useRef<AbortController>(undefined);
  const alive = useRef(true);
  const [phase, setPhase] = useState<Phase>({ at: 'looking' });
  const [spot, setSpot] = useState(spots[0]?.id ?? 'P1');
  const [scope, setScope] = useState<Scope>(SCOPES[0] as Scope);
  const [storey, setStorey] = useState<number | 'all'>('all');
  const [pick, setPick] = useState(false);
  const [unsupported, setUnsupported] = useState(false);
  const [dragged, setDragged] = useState(false);
  const times = useCheckTimes();
  const noModel = useNoModel();

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      stopper.current?.abort();
    };
  }, []);

  const current = spots.find((a) => a.id === spot) ?? spots[0];
  const waiting = phase.at === 'waiting';

  const chooseSpot = (next: string) => {
    if (waiting) return;
    look.current = undefined;
    setSpot(next);
  };

  const check = async () => {
    if (waiting) return;
    const cap = site.current?.capture(scope, storey);
    if (!cap) return;
    if (cap.marks.length === 0) {
      setPhase({ at: 'problem', problem: { kind: 'unsent', reason: 'nothing_in_view' } });
      return;
    }
    stopper.current = new AbortController();
    setPhase({ at: 'waiting', startedAt: Date.now(), marks: cap.marks.length });
    try {
      const run = await sendCheck(cap, { projectId: project.id, anchorId: spot, source: 'virtual' }, stopper.current.signal);
      if (!alive.current) return;
      // The product does not store what was planted in view, so the score goes to the result page now or never. A check made
      // with no model has no score to hand over.
      rememberJustMade(run.id, {
        ...(run.mode === 'live' ? { score: scoreCheck(run.findings, DEMO_DEFECTS, new Set(cap.inView)) } : {}),
        notJudged: { hidden: cap.hidden, leftOut: cap.leftOut },
      });
      navigate(paths.check(run.id));
    } catch (e) {
      if (alive.current) setPhase({ at: 'problem', problem: problemOf(e) });
    }
  };

  /** Save what the camera sees as a JPEG, for checking through the photo route or an agent. */
  const savePhoto = async () => {
    if (!site.current) return;
    const blob = await site.current.photo();
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `${BRAND.slug}-${project.id}-${spot}.jpg`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  };

  const title = tell(t, CAP.siteTitle);
  const header = <Header project={project.name} {...(current ? { place: sheetLine(current, lang) } : {})} />;

  if (phase.at === 'problem') {
    return (
      <PhonePage title={title} header={header} foot={<ProblemFoot problem={phase.problem} at="site" onMain={() => setPhase({ at: 'looking' })} />}>
        <div data-state="refused">
          <ProblemBody problem={phase.problem} at="site" />
        </div>
      </PhonePage>
    );
  }

  const figure = unsupported ? (
    <div className="gut">
      <StateMessage alert what={tell(t, CAP.no3d)} />
    </div>
  ) : (
    <figure>
      <div className="cap-site-pic">
        <SiteView
          ref={site}
          project={project}
          spot={spot}
          className="cap-site-view"
          label={tell(t, CAP.siteAria)}
          locked={waiting}
          look={look}
          onTurn={() => setDragged(true)}
          onUnsupported={() => setUnsupported(true)}
        />
      </div>
      <figcaption>
        <PictureCaption lines={limitLines({ source: 'virtual', checked: true }, t)} />
      </figcaption>
    </figure>
  );

  const controls = (
    <>
      {dragged ? null : <p className="q">{tell(t, CAP.dragHint)}</p>}
      {noModel ? (
        <Notice>
          {w(WORDS.noModelHead)} {tell(t, CAP.willNotLook)}
        </Notice>
      ) : null}
      <Field label={tell(t, CAP.whereToStand)}>
        <select className="cap-pick" value={spot} disabled={waiting} onChange={(e) => chooseSpot(e.target.value)}>
          {spots.map((a) => (
            <option key={a.id} value={a.id}>
              {sheetLine(a, lang)}
            </option>
          ))}
        </select>
      </Field>
      <ScopeLine text={scopeLine(scope, storey, lang, t)} open={pick} onToggle={() => setPick((v) => !v)} controls={id} />
      {pick ? <ScopeFields id={id} project={project} scope={scope} storey={storey} onScope={setScope} onStorey={setStorey} disabled={waiting} /> : null}
      {waiting ? null : <TextButton onClick={() => void savePhoto()}>{tell(t, CAP.savePhoto)}</TextButton>}
    </>
  );

  const heading = <Answer rest={tell(t, CAP.siteIntro)}>{title}</Answer>;

  if (frame === 'wide') {
    // The wide frame has no foot band: the action sits at the foot of the right column.
    const act = waiting ? (
      <Button kind="paper" onClick={() => stopper.current?.abort()}>
        {tell(t, CAP.stopWaiting)}
      </Button>
    ) : unsupported ? null : (
      <Button onClick={() => void check()}>{w(WORDS.check)}</Button>
    );
    return (
      <WidePage
        title={title}
        pic={
          <>
            <Header className="cap-wide-hdr" project={project.name} {...(current ? { place: sheetLine(current, lang) } : {})} />
            {figure}
          </>
        }
        act={act}
      >
        {heading}
        <div className="gut cap-site-controls">
          {phase.at === 'waiting' ? <WaitLines what={waitWhat(phase.marks, t)} startedAt={phase.startedAt} {...(times ? { times } : {})} /> : controls}
        </div>
      </WidePage>
    );
  }

  const foot = waiting ? (
    <WaitBand band={false} what={waitWhat(phase.marks, t)} startedAt={phase.startedAt} {...(times ? { times } : {})} onStop={() => stopper.current?.abort()} />
  ) : unsupported ? null : (
    <FootBand main={<Button onClick={() => void check()}>{w(WORDS.check)}</Button>} />
  );

  return (
    <PhonePage title={title} header={header} foot={foot}>
      <div data-state={waiting ? 'wait' : 'looking'}>
        {heading}
        {figure}
        <div className="gut cap-site-controls">{controls}</div>
      </div>
    </PhonePage>
  );
}
