import { useEffect, type ReactNode } from 'react';
import type { CheckRun } from '../../../../shared/api';
import type { Finding } from '../../../../shared/findings';
import type { Project } from '../../../../shared/types';
import { useT } from '../../lib/i18n';
import { useQuery } from '../../lib/router';
import { useProject } from '../../lib/project';
import { NotFoundState, Notice, StatePage, useFrame } from '../kit';
import { IssuePage, SentPage, checkSending } from '../sending';
import { CheckRecord } from '../setup/CheckRecord';
import '../setup/print.css';
import { FindingPhone } from './FindingPhone';
import { OpenEvidence, OpenFinding } from './OpenFinding';
import { RecordWide } from './RecordWide';
import type { JustMade } from './just-made';
import { recordPath, resultOf, sheetName, type ResultView } from './model';
import { ResultPhone } from './ResultPhone';
import { ResultWide } from './ResultWide';
import { tally } from './Scorecard';

/**
 * The page of one check: the result, or with `?n=` the finding of that number. The project is loaded here; when it
 * cannot be, a notice says so and the key plans and the sheet's name are left out. From 1024 px of width the result is one frame
 * of two panes.
 */
export function CheckResult(props: { run: CheckRun; onRun: (run: CheckRun) => void; base: string; made?: JustMade }) {
  const { run, onRun, base, made } = props;
  const q = useQuery();
  const loaded = useProject(run.projectId);
  const project = loaded.state === 'ready' ? loaded.project : undefined;
  const raw = q.get('n');

  // A screen reader starts at the new screen when the finding changes.
  useEffect(() => {
    document.getElementById('main')?.focus({ preventScroll: true });
  }, [raw]);

  const screen = <Screen run={run} onRun={onRun} base={base} made={made} loaded={loaded} />;
  const finding = raw === null ? undefined : run.findings.find((f) => f.n === Number(raw));
  if (raw !== null && (!finding || resultOf(run).state === 'no_model')) return screen;

  // The browser's own print command prints setup's record of this check and none of the screen: setup's print.css hides
  // `.pr-screen` and shows `.pr-print` on paper.
  const score = made?.score;
  const scorecard = score ? tally(score) : undefined;
  return (
    <>
      <div className="rg-screen pr-screen">{screen}</div>
      <div className="pr-print">
        <CheckRecord
          run={run}
          {...(project ? { project } : {})}
          {...(scorecard ? { scorecard: { planted: scorecard.planted, caught: scorecard.caught, missed: scorecard.missed, falseAlarms: scorecard.fa } } : {})}
        />
      </div>
    </>
  );
}

/** What the address asks for: the issue or the sent state of one finding, the finding, or the result. */
function Screen(props: { run: CheckRun; onRun: (run: CheckRun) => void; base: string; made?: JustMade; loaded: ReturnType<typeof useProject> }) {
  const { run, onRun, base, made, loaded } = props;
  const q = useQuery();
  const frame = useFrame();
  const { lang } = useT();
  const project = loaded.state === 'ready' ? loaded.project : undefined;
  const view = resultOf(run);
  const notice =
    loaded.state === 'error' ? (
      <Notice alert className="gut">
        <span lang="en">{loaded.message}</span>
      </Notice>
    ) : undefined;

  const raw = q.get('n');
  const s = checkSending(q);
  // The header's place line of the pages that sending builds.
  const place = sheetName(project, run.anchorId, lang);

  if (s !== undefined && view.state !== 'no_model') {
    return s.view === 'issue' ? <IssuePage key={`${run.id}:${s.n}`} run={run} n={s.n} place={place} /> : <SentPage key={`${run.id}:${s.n}`} run={run} n={s.n} place={place} />;
  }

  if (raw === null) {
    if (frame === 'wide') {
      // No finding named: the scorecard stands in its place when there is one, else the worst finding is open.
      const first = made?.score || view.state === 'no_model' ? undefined : view.need[0];
      return <Wide run={run} project={project} view={view} base={base} made={made} notice={notice} open={first} onRun={onRun} />;
    }
    return <ResultPhone run={run} project={project} base={base} made={made} notice={notice} reportReady />;
  }

  const n = Number(raw);
  const finding = view.state === 'no_model' ? undefined : run.findings.find((f) => f.n === n);
  if (!finding) {
    return (
      <StatePage project={run.projectName}>
        <NotFoundState />
      </StatePage>
    );
  }
  if (frame === 'wide' && q.get('view') === 'record') {
    return <RecordWide run={run} finding={finding} view={view} base={base} {...(project ? { project } : {})} {...(notice ? { notice } : {})} />;
  }
  if (frame === 'wide') return <Wide run={run} project={project} view={view} base={base} made={made} notice={notice} open={finding} onRun={onRun} />;
  return <FindingPhone key={finding.n} run={run} finding={finding} project={project} view={view} base={base} onRun={onRun} notice={notice} issueReady />;
}

/** The laptop's frame with the open finding and its decisions under the list. */
export function Wide(props: {
  run: CheckRun;
  project?: Project;
  view: ResultView;
  base: string;
  made?: JustMade;
  notice?: ReactNode;
  open?: Finding;
  onRun: (run: CheckRun) => void;
}) {
  const { run, project, view, base, made, notice, open, onRun } = props;
  const projectProp = project ? { project } : {};
  // An empty block would still give the picture the key and the height of a pane with evidence.
  const evid = open && run.marks.some((m) => m.n === open.n) ? <OpenEvidence run={run} finding={open} /> : undefined;
  return (
    <ResultWide run={run} view={view} base={base} {...projectProp} {...(made ? { made } : {})} {...(notice ? { notice } : {})} {...(open ? { open } : {})} {...(evid ? { evid } : {})}>
      {open ? <OpenFinding key={open.n} run={run} finding={open} view={view} base={base} onRun={onRun} issueReady recordTo={recordPath(base, open.n)} {...projectProp} /> : null}
    </ResultWide>
  );
}
