import { Fragment, useEffect, useRef, type ReactNode } from 'react';
import type { CheckRun } from '../../../../shared/api';
import { needsPerson, type Finding } from '../../../../shared/findings';
import type { Project } from '../../../../shared/types';
import { WORDS } from '../../../../shared/words';
import { ApiFailure } from '../../lib/api';
import { useT } from '../../lib/i18n';
import { EvidencePicture, KeyPlan, planGrid, planMarkOf, scaleOfRun, viewpointOfRun } from '../draw';
import { Button, Notice, Plate, SaidByModel, SaidByTable, TextButton } from '../kit';
import { SentLines, sentRecord } from '../sending';
import { SEVERITY_SENTENCE, secondLookWords, useConfidenceText, useStatusText } from '../status-words';
import { footPlan, type Act } from './decide';
import { clock } from './format';
import { againPath, findingNames, findingPath, issuePath, type ResultView } from './model';
import { checkAgainFromHere, codeTableText, confirmOnSite, decidedWords, decisionNotSaved, draftTheIssue, nextWords, reasonText, sourcesAndRecord } from './text';
import { useDecide } from './useDecide';

/**
 * The open finding of the laptop's result, under the list in the same column: the outcome with its confidence and
 * second look, the reason, the key plan with the Site and Drawing crops side by side, the model's words and the code
 * table's; then the sentence for a person and the decisions the outcome allows, or the decided line with Undo. What is
 * offered is `footPlan`, the same as on the phone. A decision changes the screen only when the server has answered.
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
  const { run, finding: f, project, view, base, onRun, issueReady, recordTo } = props;
  const { t, w, lang } = useT();
  const statusText = useStatusText();
  const confidenceText = useConfidenceText();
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
  const looks = secondLookWords(f);
  const element = project?.elements.find((e) => e.id === f.elementId);
  const hindi = lang === 'hi';
  const S = hindi ? 84 : 108;

  const reason = reasonText(f, lang);
  const scale = scaleOfRun(run);
  const outline =
    f.status === 'as_designed' && typeof scale?.errorCm === 'number' ? w(WORDS.passOutline, { cm: Math.round(scale.errorCm) }) : undefined;
  const hasPicture = run.marks.some((m) => m.n === f.n);

  const standards = f.reference
    .split('; ')
    .filter((s) => s.length > 0)
    .map((s) => ({ key: s, ...codeTableText(s, lang) }));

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
        {f.decision.verdict === 'dismissed' ? <span className="q">{clock(f.decision.at)}</span> : null}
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
          <span key={key}>
            {i > 0 ? ' ' : ''}
            {w(WORDS[key])}
          </span>
        ))}
      </p>
    ) : null;

  return (
    <>
      <section className="wx-find" aria-label={`${what}, ${where}`} data-outcome={f.status}>
        <p className="wx-top">
          <span className="outcome">
            {cannot ? <Plate n={f.n} cannot /> : null}
            {statusText(f.status)}
          </span>
          {f.status !== 'not_assessed' ? <span className="conf">{confidenceText(f.confidence)}</span> : null}
          {looks ? <span className="conf">{t(looks[0], looks[1])}</span> : null}
          {recordTo ? <TextButton to={recordTo}>{sourcesAndRecord(t)}</TextButton> : null}
        </p>
        {reason ? (
          <p className="q" lang={reason.lang}>
            {reason.text}
          </p>
        ) : null}
        {outline ? <p className="q">{outline}</p> : null}
        <div className="wx-ev">
          {project && element ? (
            <KeyPlan
              {...planGrid(project)}
              mark={planMarkOf(element)}
              grid={element.grid}
              size={hindi ? 96 : 104}
              {...(hindi ? {} : { viewpoint: viewpointOfRun(run) })}
              plain={!needsPerson(f)}
            />
          ) : null}
          {hasPicture ? (
            <>
              <EvidencePicture run={run} n={f.n} which="site" what={what} size={S} />
              <EvidencePicture run={run} n={f.n} which="drawing" what={what} size={S} />
            </>
          ) : null}
        </div>
        {f.note ? (
          <SaidByModel model={run.model} lang="en">
            {f.note}
          </SaidByModel>
        ) : null}
        {f.severity !== 'none' ? (
          <SaidByTable
            severity={t(...SEVERITY_SENTENCE[f.severity as 'high' | 'medium' | 'low'])}
            standard={standards.map((s, i) => (
              <Fragment key={s.key}>
                {i > 0 ? '; ' : ''}
                <span lang={s.lang}>{s.text}</span>
              </Fragment>
            ))}
          />
        ) : null}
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
