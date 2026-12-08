import type { ReactNode } from 'react';
import type { CheckRun } from '../../../../shared/api';
import type { Finding } from '../../../../shared/findings';
import type { Project } from '../../../../shared/types';
import { WORDS } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { Answer, Button, Header, ListHead, Notice, WidePage } from '../kit';
import { LineSwatch } from '../draw';
import { againPath, findingPath, notAssessedWhy, sheetName, type ResultView } from './model';
import type { JustMade } from './just-made';
import { ScoreTable } from './Scorecard';
import { FindingRow, NotAssessedLine, NotAssessedList, NotJudgedNotes, ResultFigure, RunLine, SameByKind, useSavePicture } from './parts';
import { checkAnother, howToConnect, needWords, restWords, savePicture, sourceWords } from './text';
import './wide.css';

/**
 * The result of one check on a laptop, in one frame: the picture with its rings and limits on the left; the answer,
 * the model line and the list worst first on the right. `children` is where the open finding and its decisions stand,
 * under the list. The list is not grouped by outcome here: each row says its own.
 */
export function ResultWide(props: {
  run: CheckRun;
  project?: Project;
  view: ResultView;
  base: string;
  open?: Finding;
  made?: JustMade;
  connectTo?: string;
  notice?: ReactNode;
  children?: ReactNode;
}) {
  const { run, project, view, base, open, made, connectTo, notice, children } = props;
  const { t, w, lang } = useT();
  const { save, failure: saveFailure } = useSavePicture(run);
  const hrefFor = (n: number) => findingPath(base, n);
  const sheet = sheetName(project, run.anchorId, lang);
  const projectProp = project ? { project } : {};
  const why = notAssessedWhy(run);

  const noModel = view.state === 'no_model';
  const none = view.state === 'none';
  const scored = run.source === 'virtual' && !noModel ? made?.score : undefined;
  const headline = noModel ? w(WORDS.noModelHead) : needWords(view.counts.needPerson, view.counts.total, lang);

  const left = (
    <>
      <Header project={run.projectName} place={sheet} className="wx-hdr" />
      <ResultFigure run={run} need={view.need.map((f) => f.n)} hrefFor={hrefFor} maxH="css" design={noModel ? 'on' : 'toggle'} {...projectProp}>
        {noModel ? null : (
          <p className="quiet wx-under">
            <span>{sourceWords(run.source, t)}</span>
          </p>
        )}
      </ResultFigure>
    </>
  );

  let act: ReactNode;
  let right: ReactNode;
  if (noModel) {
    act = (
      <>
        {connectTo ? (
          <Button kind="paper" to={connectTo}>
            {howToConnect(t)}
          </Button>
        ) : null}
        <Button onClick={save}>{savePicture(t)}</Button>
      </>
    );
    right = (
      <>
        <Answer rest={w(WORDS.noModelRest)}>{headline}</Answer>
        <p className="rg-legend gut">
          <LineSwatch kind="design" />
          {w(WORDS.drawing)}
        </p>
      </>
    );
  } else {
    act = scored ? (
      <Button kind="paper" to={againPath(run)}>
        {w(WORDS.checkAgain)}
      </Button>
    ) : none ? (
      <Button to={againPath(run)}>{checkAnother(t)}</Button>
    ) : undefined;
    right = (
      <>
        <Answer rest={restWords(view.counts.noDifference, w)}>{headline}</Answer>
        <RunLine run={run} className="gut" />
        {why ? <NotAssessedLine why={why} again={againPath(run)} /> : null}
        {none ? null : <ListHead left={w(WORDS.worstFirst)} right={w(WORDS.confidence)} />}
        <div className="wx-rows">
          {none ? null : (
            <ol>
              {view.need.map((f) => (
                <FindingRow key={f.n} finding={f} to={hrefFor(f.n)} current={open?.n === f.n} {...projectProp} />
              ))}
            </ol>
          )}
          <NotAssessedList items={view.notAssessed} hrefFor={hrefFor} />
          <SameByKind view={view} hrefFor={hrefFor} />
          <NotJudgedNotes {...(made ? { made } : {})} />
        </div>
        {scored && !open ? <ScoreTable score={scored} /> : null}
      </>
    );
  }

  return (
    <WidePage className="wx wx-result" title={headline} pic={left} act={act}>
      {right}
      {children}
      {saveFailure ? <Notice alert>{saveFailure}</Notice> : null}
      {notice}
    </WidePage>
  );
}
