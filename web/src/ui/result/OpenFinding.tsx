import { Fragment, useEffect, useRef, type ReactNode } from 'react';
import type { CheckRun } from '../../../../shared/api';
import type { Finding } from '../../../../shared/findings';
import type { Project } from '../../../../shared/types';
import { sentences, WORDS } from '../../../../shared/words';
import { ApiFailure } from '../../lib/api';
import { useT } from '../../lib/i18n';
import { EvidencePair, ringCaption, scaleOfRun } from '../draw';
import { Button, Notice, Plate, SaidByModel, SaidByTable, TextButton } from '../kit';
import { SentLines, sentRecord } from '../sending';
import { SEVERITY_SENTENCE } from '../status-words';
import { PassRepaired } from '../unit/repair';
import { footPlan, type Act } from './decide';
import { clock } from './format';
import { againPath, findingMode, findingNames, findingPath, issuePath, type ResultView } from './model';
import { checkAgainFromHere, codeTableText, confirmOnSite, decidedWords, decisionNotSaved, draftTheIssue, nextWords, reasonText, sourcesAndRecord } from './text';
import { useDecide } from './useDecide';

/**
 * The evidence of the open finding, for the left pane under the picture: the site and the drawing side by side with the
 * ring on both, and one caption that starts with the finding's plate. A finding with no mark has none.
 */
export function OpenEvidence(props: { run: CheckRun; finding: Finding }) {
  const { run, finding: f } = props;
  const { t, lang } = useT();
  if (!run.marks.some((m) => m.n === f.n)) return null;
  const { what } = findingNames(f, lang);
  const caption = ringCaption(run.source, scaleOfRun(run), t);
  return (
    <>
      <EvidencePair run={run} n={f.n} what={what} height={150} />
      {caption ? (
        <p className="ev-cap gut">
          <Plate n={f.n} cannot={f.status === 'cannot_judge'} />{' '}
          {sentences(caption).map((x, i) => (
            <Fragment key={i}>
              {i > 0 ? ' ' : null}
              <span>{x}</span>
            </Fragment>
          ))}
        </p>
      ) : null}
    </>
  );
}

/**
 * The open finding of the laptop's result, under the list in the same column: the reason, the model's words and the
 * code table's, with the way to the sources and the record; then the sentence for a person and the decisions the
 * outcome allows, or the decided line with Undo. The outcome and its confidence stand in the open row, the pictures in
 * the left pane (`OpenEvidence`). What is offered is `footPlan`, the same as on the phone. A decision changes the screen
 * only when the server has answered.
 */
export function OpenFinding(props: {
  run: CheckRun;
  finding: Finding;
  project?: Project;
  view: ResultView;
  base: string;
  onRun: (run: CheckRun) => void;
  issueReady?: boolean;
  recordTo?: string;
}) {
  const { run, finding: f, view, base, onRun, issueReady, recordTo } = props;
  const { t, w, lang } = useT();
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

  const { what, where } = findingNames(f, lang);
  const cannot = f.status === 'cannot_judge';
  const pass = findingMode(f) === 'pass';

  const reason = reasonText(f, lang);
  const why = f.severity === 'none' ? undefined : codeTableText(cannot ? (sentences(f.why)[0] ?? f.why) : f.why, lang);

  const plan = footPlan(f, view, { issue: issueReady === true });

  const button = (act: Act, paper: boolean): ReactNode => {
    const kind = paper ? ({ kind: 'paper' } as const) : {};
    switch (act.kind) {
      case 'confirm':
        return <Button onClick={() => confirm(f.n)}>{w(WORDS.confirm)}</Button>;
      case 'falseAlarm':
        return (
          <Button kind="paper" sub={w(WORDS.falseAlarmSub)} onClick={() => falseAlarm(f.n)}>
            {w(WORDS.falseAlarm)}
          </Button>
        );
      case 'confirmOnSite':
        return <Button onClick={() => confirm(f.n)}>{confirmOnSite(t)}</Button>;
      case 'again':
        return (
          <Button {...kind} to={againPath(run)}>
            {f.status === 'cannot_judge' ? checkAgainFromHere(t) : w(WORDS.checkAgain)}
          </Button>
        );
      case 'next':
        return (
          <Button {...kind} to={findingPath(base, act.n)}>
            {nextWords(act.n, t)}
          </Button>
        );
      case 'issue':
        return (
          <Button {...kind} to={issuePath(base, f.n)}>
            {draftTheIssue(t)}
          </Button>
        );
      case 'back':
        return (
          <Button {...kind} to={base}>
            {w(WORDS.back)}
          </Button>
        );
      case 'report':
        return null;
    }
  };

  const decided = f.decision ? (
    <p className="wx-decided" data-decided={f.decision.verdict} tabIndex={-1} ref={line}>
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
  const sent = sentRecord(run.id, f.n) ? <SentLines key={f.n} run={run} n={f.n} /> : null;

  const failed =
    failure instanceof ApiFailure ? (
      <Notice alert>
        {decisionNotSaved(t)}
        {failure.status > 0 ? <span lang="en"> {failure.message}</span> : null}
      </Notice>
    ) : null;

  const main = plan.main ? button(plan.main, false) : null;
  const other = plan.other ? button(plan.other, true) : null;
  const after =
    plan.after.length > 0 ? (
      <p className="q">
        {plan.after.map((key, i) => (
          <Fragment key={key}>
            {i > 0 ? ' ' : null}
            <span>{w(WORDS[key])}</span>
          </Fragment>
        ))}
      </p>
    ) : null;

  return (
    <>
      <section className="wx-find" aria-label={`${what}, ${where}`} data-outcome={f.status}>
        {pass ? <PassRepaired run={run} finding={f} /> : null}
        {reason ? (
          <p className="q" lang={reason.lang}>
            {reason.text}
          </p>
        ) : null}
        {f.note ? (
          <SaidByModel tight model={run.model} lang="en">
            {f.note}
          </SaidByModel>
        ) : null}
        {why ? (
          <SaidByTable
            tight
            severity={t(...SEVERITY_SENTENCE[f.severity as 'high' | 'medium' | 'low'])}
            why={<span lang={why.lang}>{why.text}</span>}
            standard={f.reference
              .split('; ')
              .filter((x) => x.length > 0)
              .map((x) => x.replace(/\s*\(.*\)$/, ''))
              .join(', ')}
          />
        ) : null}
        {recordTo ? <TextButton to={recordTo}>{sourcesAndRecord(t)}</TextButton> : null}
      </section>

      {decided || sent || failed || plan.ask || main || other || after ? (
        <div className="wx-act">
          {decided}
          {sent}
          {failed}
          {plan.ask ? <p className="wx-ask">{w(WORDS[plan.ask])}</p> : null}
          {main || other ? (
            <div className="wx-two">
              {other}
              {main}
              {after}
            </div>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
