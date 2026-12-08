import { useState, type ReactNode } from 'react';
import { BRAND } from '../../../../shared/brand';
import type { CheckRun } from '../../../../shared/api';
import type { Project } from '../../../../shared/types';
import { WORDS } from '../../../../shared/words';
import { api } from '../../lib/api';
import { useT } from '../../lib/i18n';
import { paths } from '../../lib/router';
import { Answer, Button, cx, FootBand, Header, ListHead, Notice, PhonePage } from '../kit';
import { LineSwatch } from '../draw';
import { againPath, findingPath, mainStep, notAssessedWhy, reportPath, resultOf, sheetName } from './model';
import type { JustMade } from './just-made';
import { ScorePhone } from './Scorecard';
import { NotAssessedLine, NotAssessedList, NotJudgedNotes, OutcomeGroups, ResultFigure, RunLine, SameByKind } from './parts';
import { allChecks, checkAnother, dayReport, howToConnect, needWords, nextWords, restWords, savePicture } from './text';

/** Keeps the picture of a check on the device: the stored picture, as a file. A failed load is the caller's to show. */
async function savePhoto(run: CheckRun): Promise<void> {
  const url = await api.image(run.images.photo);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${BRAND.slug}-${run.projectId}-${run.anchorId}.jpg`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/**
 * The result of one check on a phone: the answer, the picture with its limits, the list worst first, and the one
 * main action. Three states: something needs a person, nothing does, and no model was connected.
 */
export function ResultPhone(props: {
  run: CheckRun;
  project?: Project;
  base: string;
  made?: JustMade;
  reportReady?: boolean;
  connectTo?: string;
  notice?: ReactNode;
}) {
  const { run, project, base, made, reportReady, connectTo, notice } = props;
  const { t, w, lang } = useT();
  const [saveFailure, setSaveFailure] = useState<string | undefined>();
  const view = resultOf(run);
  const step = mainStep(view);
  const hrefFor = (n: number) => findingPath(base, n);
  const sheet = sheetName(project, run.anchorId, lang);
  const projectProp = project ? { project } : {};
  const why = notAssessedWhy(run);

  const noModel = view.state === 'no_model';
  const scored = run.source === 'virtual' && !noModel ? made?.score : undefined;
  const headline = noModel ? w(WORDS.noModelHead) : needWords(view.counts.needPerson, view.counts.total, lang);

  const save = () => {
    setSaveFailure(undefined);
    savePhoto(run).catch((failure: unknown) => {
      if (!(failure instanceof Error)) throw failure;
      setSaveFailure(failure.message);
    });
  };

  let main: ReactNode;
  switch (step.kind) {
    case 'start':
      main = <Button to={hrefFor(step.n)}>{w(WORDS.startWorst, { n: step.n })}</Button>;
      break;
    case 'next':
      main = <Button to={hrefFor(step.n)}>{nextWords(step.n, t)}</Button>;
      break;
    case 'report':
      main = reportReady ? <Button to={reportPath(run.projectId)}>{dayReport(t)}</Button> : <Button to={paths.checks}>{allChecks(t)}</Button>;
      break;
    case 'another':
      main = <Button to={againPath(run)}>{checkAnother(t)}</Button>;
      break;
    case 'save':
      main = <Button onClick={save}>{savePicture(t)}</Button>;
      break;
  }

  let body: ReactNode;
  if (noModel) {
    body = (
      <>
        <Answer rest={w(WORDS.noModelRest)}>{headline}</Answer>
        <ResultFigure run={run} need={[]} design="on" phone maxH="css" {...projectProp}>
          <p className="rg-legend gut">
            <LineSwatch kind="design" />
            {w(WORDS.drawing)}
          </p>
        </ResultFigure>
        {connectTo ? (
          <div className="rg-act gut">
            <Button kind="paper" to={connectTo}>
              {howToConnect(t)}
            </Button>
          </div>
        ) : null}
      </>
    );
  } else if (view.state === 'none') {
    body = (
      <>
        <Answer rest={restWords(view.counts.noDifference, w)}>{headline}</Answer>
        {why ? <NotAssessedLine why={why} again={againPath(run)} /> : null}
        <ResultFigure run={run} need={[]} phone maxH="css" {...projectProp}>
          <RunLine run={run} className="gut" />
        </ResultFigure>
        <NotAssessedList items={view.notAssessed} hrefFor={hrefFor} />
        <SameByKind view={view} hrefFor={hrefFor} />
        {scored ? <ScorePhone score={scored} hrefFor={hrefFor} /> : null}
        <NotJudgedNotes {...(made ? { made } : {})} />
      </>
    );
  } else {
    body = (
      <>
        <Answer rest={restWords(view.counts.noDifference, w)}>{headline}</Answer>
        {why ? <NotAssessedLine why={why} again={againPath(run)} /> : null}
        <ResultFigure run={run} need={view.need.map((f) => f.n)} hrefFor={hrefFor} phone maxH="css" {...projectProp}>
          <RunLine run={run} className="gut" />
        </ResultFigure>
        <ListHead left={w(WORDS.worstFirst)} right={w(WORDS.confidence)} />
        <OutcomeGroups view={view} hrefFor={hrefFor} {...projectProp} />
        <NotAssessedList items={view.notAssessed} hrefFor={hrefFor} />
        <SameByKind view={view} hrefFor={hrefFor} />
        {scored ? <ScorePhone score={scored} hrefFor={hrefFor} /> : null}
        <NotJudgedNotes {...(made ? { made } : {})} />
      </>
    );
  }

  return (
    <PhonePage
      className={cx('rg-page', view.state === 'none' && 'rg-page--none', noModel && 'rg-page--no-model')}
      mainClassName="rg-main"
      title={headline}
      header={<Header project={run.projectName} place={sheet} />}
      foot={<FootBand main={main} />}
    >
      {body}
      {saveFailure ? <Notice alert>{saveFailure}</Notice> : null}
      {notice}
    </PhonePage>
  );
}
