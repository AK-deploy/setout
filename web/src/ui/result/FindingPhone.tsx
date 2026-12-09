import { Fragment, useEffect, useRef, type ReactNode } from 'react';
import type { CheckRun } from '../../../../shared/api';
import type { Finding } from '../../../../shared/findings';
import type { Project } from '../../../../shared/types';
import { WORDS } from '../../../../shared/words';
import { ApiFailure } from '../../lib/api';
import { useT } from '../../lib/i18n';
import { Button, FootBand, HeaderRow, Notice, PhonePage, TextButton } from '../kit';
import { SentLines, sentRecord } from '../sending';
import { useStatusText } from '../status-words';
import { footPlan, type Act } from './decide';
import { FindingBody } from './FindingBody';
import { clock } from './format';
import { againPath, findingNames, findingPath, issuePath, sheetName, type ResultView } from './model';
import { checkAgainFromHere, confirmOnSite, decidedWords, decisionNotSaved, draftTheIssue, nextWords } from './text';
import { useDecide } from './useDecide';

/**
 * One finding on the phone, with what a person can do about it: the page of FindingBody, the decided line with Undo, a
 * decision that could not be saved, and the foot band the outcome allows. A decision changes the screen only when the
 * server has answered.
 */
export function FindingPhone(props: {
  run: CheckRun;
  finding: Finding;
  project?: Project;
  view: ResultView;
  base: string;
  onRun: (run: CheckRun) => void;
  issueReady?: boolean;
  notice?: ReactNode;
}) {
  const { run, finding: f, project, view, base, onRun, issueReady, notice } = props;
  const { t, w, lang } = useT();
  const statusText = useStatusText();
  const { failure, confirm, falseAlarm, undo } = useDecide(run, onRun);
  const line = useRef<HTMLParagraphElement>(null);
  const verdict = f.decision?.verdict;
  const seen = useRef<{ n: number; verdict: typeof verdict }>({ n: f.n, verdict });

  // When a decision appears, focus goes to its line; after Undo, to the main landmark.
  useEffect(() => {
    const before = seen.current;
    seen.current = { n: f.n, verdict };
    if (before.n !== f.n || before.verdict === verdict) return;
    if (verdict) line.current?.focus();
    else document.getElementById('main')?.focus();
  }, [f.n, verdict]);

  if (failure !== undefined && !(failure instanceof ApiFailure)) throw failure;

  const plan = footPlan(f, view, { issue: issueReady === true });
  const { what } = findingNames(f, lang);

  const button = (act: Act, kind?: 'alt'): ReactNode => {
    switch (act.kind) {
      case 'confirm':
        return <Button onClick={() => confirm(f.n)}>{w(WORDS.confirm)}</Button>;
      case 'falseAlarm':
        return (
          <Button kind="alt" sub={w(WORDS.falseAlarmSub)} onClick={() => falseAlarm(f.n)}>
            {w(WORDS.falseAlarm)}
          </Button>
        );
      case 'confirmOnSite':
        return <Button onClick={() => confirm(f.n)}>{confirmOnSite(t)}</Button>;
      case 'again':
        return (
          <Button {...(kind ? { kind } : {})} to={againPath(run)}>
            {f.status === 'cannot_judge' ? checkAgainFromHere(t) : w(WORDS.checkAgain)}
          </Button>
        );
      case 'next':
        return (
          <Button {...(kind ? { kind } : {})} to={findingPath(base, act.n)}>
            {nextWords(act.n, t)}
          </Button>
        );
      case 'issue':
        return (
          <Button {...(kind ? { kind } : {})} to={issuePath(base, f.n)}>
            {draftTheIssue(t)}
          </Button>
        );
      case 'back':
        return (
          <Button {...(kind ? { kind } : {})} to={base}>
            {w(WORDS.back)}
          </Button>
        );
      case 'report':
        return null;
    }
  };

  const decided = f.decision ? (
    <p className="f-decided gut" data-decided={f.decision.verdict} tabIndex={-1} ref={line}>
      <span>
        {decidedWords(f.decision, t)}
        {f.decision.verdict === 'dismissed' ? (
          <>
            {' '}
            <span className="q">{clock(f.decision.at)}</span>
          </>
        ) : null}
      </span>
      <TextButton onClick={() => undo(f.n)}>{w(WORDS.undo)}</TextButton>
    </p>
  ) : null;

  // What this browser knows about the message of this finding, under its decision line.
  const sent = sentRecord(run.id, f.n) ? (
    <div className="gut">
      <SentLines key={f.n} run={run} n={f.n} />
    </div>
  ) : null;

  const failed =
    failure instanceof ApiFailure ? (
      <Notice alert className="gut">
        {decisionNotSaved(t)}
        {failure.status > 0 ? <span lang="en"> {failure.message}</span> : null}
      </Notice>
    ) : null;

  const after =
    plan.after.length > 0
      ? plan.after.map((key, i) => (
          <Fragment key={key}>
            {i > 0 ? ' ' : null}
            <span>{w(WORDS[key])}</span>
          </Fragment>
        ))
      : undefined;
  const foot = plan.main ? (
    <FootBand
      className="foot--finding"
      {...(plan.ask ? { ask: w(WORDS[plan.ask]) } : {})}
      main={button(plan.main)}
      {...(plan.other ? { other: button(plan.other, 'alt') } : {})}
      {...(after ? { after } : {})}
    />
  ) : undefined;

  return (
    <PhonePage
      className="f-page"
      title={`${what}, ${statusText(f.status)}`}
      header={<HeaderRow place={sheetName(project, run.anchorId, lang)} />}
      {...(foot ? { foot } : {})}
    >
      <FindingBody run={run} finding={f} view={view} base={base} {...(project ? { project } : {})}>
        {decided}
        {sent}
        {failed}
      </FindingBody>
      {notice}
    </PhonePage>
  );
}
