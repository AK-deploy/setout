import { useEffect } from 'react';
import type { CheckRun } from '../../../../shared/api';
import { useQuery } from '../../lib/router';
import { useProject } from '../../lib/project';
import { NotFoundState, Notice, StatePage, useFrame } from '../kit';
import { FindingPhone } from './FindingPhone';
import type { JustMade } from './just-made';
import { resultOf } from './model';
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
    if (frame === 'wide') return <ResultWide run={run} project={project} view={view} base={base} made={made} notice={notice} />;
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
  if (frame === 'wide') return <ResultWide run={run} project={project} view={view} base={base} made={made} notice={notice} open={finding} />;
  return <FindingPhone run={run} finding={finding} project={project} view={view} base={base} onRun={onRun} notice={notice} />;
}
