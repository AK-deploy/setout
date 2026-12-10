import { useEffect, useMemo, useRef, useState } from 'react';
import { SCOPES, type Scope } from '../../../shared/check/marks';
import { DEMO_DEFECTS } from '../../../shared/demo';
import { type CheckProblem, problemOf } from '../check/problem';
import { sendCheck } from '../check/run';
import { scoreCheck } from '../check/score';
import { useT } from '../lib/i18n';
import { jobWords } from './start/jobs';
import { getDemo } from '../lib/project';
import { navigate, paths } from '../lib/router';
import { Sheet, TitleBlock } from './kit';
import { rememberJustMade } from './result';
import { useExpectedCheckMs, useNoModel } from './capture/hooks';
import { ProblemBody, ProblemKeys } from './capture/ProblemBody';
import { SiteSheet } from './capture/SiteSheet';
import { SiteView, type SiteLook, type SiteViewHandle } from './capture/SiteView';
import { SITE } from './capture/site-words';
import { tell } from './capture/words';

type Phase = { at: 'looking' } | { at: 'waiting' } | { at: 'done'; runId: string } | { at: 'problem'; problem: CheckProblem };

/**
 * The simulated as-built site: stand on a spot, look round, and run a real check against the drawings. A finished check is
 * the result page's (/checks/:id); this page hands over the score of the check, which only this page can compute.
 */
export function VirtualSite() {
  const { t, lang } = useT();
  const project = getDemo();
  const spots = useMemo(() => project.anchors.filter((a) => a.kind === 'upright'), [project]);
  const site = useRef<SiteViewHandle>(null);
  const look = useRef<SiteLook>(undefined);
  const stopper = useRef<AbortController>(undefined);
  const alive = useRef(true);
  const swayed = useRef(false);
  const [phase, setPhase] = useState<Phase>({ at: 'looking' });
  const [spot, setSpot] = useState(spots[0]?.id ?? 'P1');
  const [storey, setStorey] = useState<number | 'all'>('all');
  const [unsupported, setUnsupported] = useState(false);
  const noModel = useNoModel();
  const expectedMs = useExpectedCheckMs();
  // Everything in view on the chosen floors is checked.
  const scope = SCOPES[0] as Scope;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      stopper.current?.abort();
    };
  }, []);

  // The scene sways once a visit: after its first drawing the page says it has.
  useEffect(() => {
    swayed.current = true;
  }, []);

  const waiting = phase.at === 'waiting' || phase.at === 'done';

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
    setPhase({ at: 'waiting' });
    try {
      const run = await sendCheck(cap, { projectId: project.id, anchorId: spot, source: 'virtual' }, stopper.current.signal);
      if (!alive.current) return;
      // The product does not store what was planted in view, so the score goes to the result page now or never. A check made
      // with no model has no score to hand over.
      rememberJustMade(run.id, {
        ...(run.mode === 'live' ? { score: scoreCheck(run.findings, DEMO_DEFECTS, new Set(cap.inView)) } : {}),
        notJudged: { hidden: cap.hidden, leftOut: cap.leftOut },
      });
      // The string closes first; the result opens from onClosed.
      setPhase({ at: 'done', runId: run.id });
    } catch (e) {
      if (alive.current) setPhase({ at: 'problem', problem: problemOf(e) });
    }
  };

  if (phase.at === 'problem') {
    return (
      <Sheet
        className="s2"
        title={tell(t, SITE.title)}
        field={
          <div data-state="refused">
            <ProblemBody problem={phase.problem} at="site" />
          </div>
        }
        foot={
          <TitleBlock back={paths.home} title={tell(t, SITE.title)} sub={jobWords(project, lang).name} mark={spot}>
            <ProblemKeys problem={phase.problem} at="site" onMain={() => setPhase({ at: 'looking' })} />
          </TitleBlock>
        }
      />
    );
  }

  return (
    <SiteSheet
      project={project}
      spot={spot}
      onSpot={chooseSpot}
      storey={storey}
      onStorey={setStorey}
      phase={phase.at === 'done' ? 'done' : phase.at === 'waiting' ? 'waiting' : 'looking'}
      expectedMs={expectedMs}
      noModel={noModel}
      unsupported={unsupported}
      scene={
        unsupported ? null : (
          <SiteView
            ref={site}
            project={project}
            spot={spot}
            className="scene-view"
            label={tell(t, SITE.scene, { id: spot })}
            locked={waiting}
            look={look}
            sway={!swayed.current}
            onUnsupported={() => setUnsupported(true)}
          />
        )
      }
      onTurn={(dir) => site.current?.turn(dir)}
      onCheck={() => void check()}
      onStop={() => stopper.current?.abort()}
      onClosed={() => {
        if (phase.at === 'done') navigate(paths.check(phase.runId));
      }}
    />
  );
}
