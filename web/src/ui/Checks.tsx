import { useEffect, useState } from 'react';
import type { CheckRun } from '../../../shared/api';
import { WORDS } from '../../../shared/words';
import { ApiFailure, api } from '../lib/api';
import { useT } from '../lib/i18n';
import { paths, useQuery } from '../lib/router';
import { Button, FailureState, LoadingState, StateMessage, StatePage, useFrame } from './kit';
import { ReportPage, reportAsked } from './sending';
import { CheckResult, ChecksPhone, ChecksWide, justMade, onlyThisBrowser } from './result';

/** The project's name from the list of checks, once the list is loaded; nothing before. */
function nameOf(runs: readonly CheckRun[] | undefined, projectId: string): { projectName?: string } {
  const name = runs?.find((r) => r.projectId === projectId)?.projectName;
  return name === undefined ? {} : { projectName: name };
}

/** The checks made in this browser: the list, or the kit's state for none, loading and failure. */
export function Checks() {
  const { w } = useT();
  const frame = useFrame();
  const q = useQuery();
  const [runs, setRuns] = useState<CheckRun[]>();
  const [failure, setFailure] = useState<unknown>();
  const [turn, setTurn] = useState(0);

  useEffect(() => {
    let alive = true;
    setFailure(undefined);
    api
      .checks()
      .then((r) => alive && setRuns(r))
      .catch((e: unknown) => alive && setFailure(e));
    return () => {
      alive = false;
    };
  }, [turn]);

  // The day report is a state of this route: it asks the server for its own data and needs only the project's name from the list.
  const r = reportAsked(q);
  if (r !== undefined) {
    return <ReportPage projectId={r.projectId} {...(r.day ? { day: r.day } : {})} {...nameOf(runs, r.projectId)} />;
  }

  if (failure !== undefined) {
    return (
      <StatePage>
        <FailureState failure={failure} onRetry={() => setTurn((v) => v + 1)} />
      </StatePage>
    );
  }
  if (!runs) {
    return (
      <StatePage>
        <LoadingState />
      </StatePage>
    );
  }
  if (runs.length === 0) {
    return (
      <StatePage>
        <StateMessage
          what={w(WORDS.noChecks)}
          todo={w(WORDS.noChecksDo)}
          action={
            <Button kind="paper" to={paths.site}>
              {w(WORDS.tryVirtualSite)}
            </Button>
          }
        />
      </StatePage>
    );
  }
  return frame === 'wide' ? <ChecksWide runs={runs} reportReady /> : <ChecksPhone runs={runs} reportReady />;
}

/**
 * One check: it is loaded here, and CheckResult shows the result or, with `?n=`, the finding. A check that cannot be
 * loaded is a state with its reason and a way on, never a page made from anything but the server's answer.
 */
export function CheckPage({ id }: { id: string }) {
  const { t, w } = useT();
  const [run, setRun] = useState<CheckRun>();
  const [failure, setFailure] = useState<unknown>();
  const [turn, setTurn] = useState(0);

  useEffect(() => {
    let alive = true;
    setFailure(undefined);
    api
      .run(id)
      .then((r) => alive && setRun(r))
      .catch((e: unknown) => alive && setFailure(e));
    return () => {
      alive = false;
    };
  }, [id, turn]);

  if (failure !== undefined) {
    if (failure instanceof ApiFailure && failure.status === 404) {
      return (
        <StatePage>
          <StateMessage
            what={w(WORDS.notFound)}
            todo={onlyThisBrowser(t)}
            action={
              <Button kind="paper" to={paths.home}>
                {w(WORDS.goToStart)}
              </Button>
            }
          />
        </StatePage>
      );
    }
    return (
      <StatePage>
        <FailureState failure={failure} onRetry={() => setTurn((v) => v + 1)} />
      </StatePage>
    );
  }
  if (!run) {
    return (
      <StatePage>
        <LoadingState />
      </StatePage>
    );
  }
  return <CheckResult run={run} onRun={setRun} base={paths.check(run.id)} made={justMade(run.id)} />;
}
