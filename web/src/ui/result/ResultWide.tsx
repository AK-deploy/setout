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
import { FindingRow, NotAssessedLine, NotAssessedList, NotJudgedNotes, OpenRow, ResultFigure, SameByKind, useSavePicture } from './parts';
import { checkAnother, howToConnect, needWords, restWords, savePicture, sourceWords } from './text';
import './wide.css';

/**
 * The result of one check on a laptop, in one frame: the picture with its rings and limits on the left; the answer,
 * the model line and the list worst first on the right. `children` is where the open finding and its decisions stand,
 * under the list. The list is not grouped by outcome here: each row says its own. The open finding's row is opened in
 * place; `evid` is the evidence of the open finding, in a block under the quiet line of the left pane.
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
  evid?: ReactNode;
  children?: ReactNode;
}) {
  const { run, project, view, base, open, made, connectTo, notice, evid, children } = props;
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
      <ResultFigure
        key={evid ? 'evid' : 'alone'}
        run={run}
        need={view.need.map((f) => f.n)}
        hrefFor={hrefFor}
        maxH="css"
        design={noModel ? 'on' : 'toggle'}
        source={sourceWords(run.source, t)}
        {...projectProp}
      />
      {evid ? <section className="wx-evid">{evid}</section> : null}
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
        <Answer rest={restWords(run, w)}>{headline}</Answer>
        {why ? <NotAssessedLine why={why} again={againPath(run)} /> : null}
        {none ? null : <ListHead left={w(WORDS.worstFirst)} right={w(WORDS.secondLook)} />}
        <div className="wx-rows">
          {none ? null : (
            <ol>
              {view.need.map((f) =>
                open?.n === f.n ? (
                  <OpenRow key={f.n} finding={f} run={run} to={hrefFor(f.n)} {...projectProp} />
                ) : (
                  <FindingRow key={f.n} finding={f} to={hrefFor(f.n)} {...projectProp} />
                ),
              )}
            </ol>
          )}
          <NotAssessedList items={view.notAssessed} hrefFor={hrefFor} {...(why ? { why } : {})} />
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
