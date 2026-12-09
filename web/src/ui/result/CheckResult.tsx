import { useEffect, type ReactNode } from 'react';
import type { CheckRun } from '../../../../shared/api';
import type { Finding } from '../../../../shared/findings';
import type { Project } from '../../../../shared/types';
import { useQuery } from '../../lib/router';
import { useProject } from '../../lib/project';
import { NotFoundState, Notice, StatePage, useFrame } from '../kit';
import { FindingPhone } from './FindingPhone';
import { OpenFinding } from './OpenFinding';
import { RecordWide } from './RecordWide';
import type { JustMade } from './just-made';
import { recordPath, resultOf, type ResultView } from './model';
import { ResultPhone } from './ResultPhone';
import { ResultWide } from './ResultWide';

/**
 * The page of one check: the result, or with `?n=` the finding of that number. The project is loaded here; when it
 * cannot be, a notice says so and the key plans and the sheet's name are left out. From 1024 px of width the result is one frame
 * of two panes.
 */
export function CheckResult(props: { run: CheckRun; onRun: (run: CheckRun) => void; base: string; made?: JustMade }) {
  const { run, onRun, base, made } = props;
  const q = useQuery();
  const frame = useFrame();
  const loaded = useProject(run.projectId);
  const project = loaded.state === 'ready' ? loaded.project : undefined;
  const view = resultOf(run);
  const notice =
    loaded.state === 'error' ? (
      <Notice alert className="gut">
        <span lang="en">{loaded.message}</span>
      </Notice>
    ) : undefined;

  const raw = q.get('n');

  // A screen reader starts at the new screen when the finding changes.
  useEffect(() => {
    document.getElementById('main')?.focus({ preventScroll: true });
  }, [raw]);

  if (raw === null) {
    if (frame === 'wide') {
      // No finding named: the scorecard stands in its place when there is one, else the worst finding is open.
      const first = made?.score || view.state === 'no_model' ? undefined : view.need[0];
      return <Wide run={run} project={project} view={view} base={base} made={made} notice={notice} open={first} onRun={onRun} />;
    }
    return <ResultPhone run={run} project={project} base={base} made={made} notice={notice} />;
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
  return <FindingPhone run={run} finding={finding} project={project} view={view} base={base} onRun={onRun} notice={notice} />;
}

/** The laptop's frame with the open finding and its decisions under the list. */
function Wide(props: {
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
  return (
    <ResultWide run={run} view={view} base={base} {...projectProp} {...(made ? { made } : {})} {...(notice ? { notice } : {})} {...(open ? { open } : {})}>
      {open ? <OpenFinding run={run} finding={open} view={view} base={base} onRun={onRun} recordTo={recordPath(base, open.n)} {...projectProp} /> : null}
    </ResultWide>
  );
}
