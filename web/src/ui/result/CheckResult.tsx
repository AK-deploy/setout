import { useEffect } from 'react';
import type { CheckRun } from '../../../../shared/api';
import { useT } from '../../lib/i18n';
import { useQuery } from '../../lib/router';
import { useProject } from '../../lib/project';
import { NotFoundState, Notice, StatePage } from '../kit';
import { IssuePage, SentPage, checkSending } from '../sending';
import { CheckRecord } from '../setup/CheckRecord';
import '../setup/print.css';
import { FindingSheet } from './FindingSheet';
import type { JustMade } from './just-made';
import { resultOf, sheetName } from './model';
import { RecordSheet } from './RecordSheet';
import { ResultSheet } from './ResultSheet';
import { tally } from './tally';

/**
 * The page of one check: the result, or with `?n=` the finding of that number, or with `?view=record` the Details. One sheet
 * at every width. The project is loaded here; when it cannot be, a notice says so and the key plans and the sheet's name are left out.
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
  const { lang } = useT();
  const project = loaded.state === 'ready' ? loaded.project : undefined;
  const view = resultOf(run);
  const notice =
    loaded.state === 'error' ? (
      <Notice alert className="r-note">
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

  const record = q.get('view') === 'record';
  if (raw === null) {
    return record ? (
      <RecordSheet run={run} view={view} base={base} {...(project ? { project } : {})} {...(made ? { made } : {})} {...(notice ? { notice } : {})} />
    ) : (
      <ResultSheet run={run} base={base} {...(project ? { project } : {})} {...(made ? { made } : {})} {...(notice ? { notice } : {})} />
    );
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
  return record ? (
    <RecordSheet run={run} view={view} base={base} finding={finding} {...(project ? { project } : {})} {...(notice ? { notice } : {})} />
  ) : (
    <FindingSheet key={finding.n} run={run} finding={finding} view={view} base={base} onRun={onRun} {...(project ? { project } : {})} {...(notice ? { notice } : {})} />
  );
}
