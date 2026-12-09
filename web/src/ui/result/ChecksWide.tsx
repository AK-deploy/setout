import { Fragment, type ReactNode } from 'react';
import type { CheckRun } from '../../../../shared/api';
import { WORDS, plain, sentences } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { Link, paths, useQuery, withQuery } from '../../lib/router';
import { Button, Header, WidePage, rupees, seconds } from '../kit';
import { AgentAccess } from './AgentAccess';
import { whenShort } from './format';
import { findingPath, reportPath, resultOf } from './model';
import { RunLine, ResultFigure } from './parts';
import { listFacts, useProjectsOf } from './projects';
import { checksColumns, checksTitle, dayReport, needWords, noModelRow, ofWords, openThisCheck, restWords, sourceWords } from './text';
import './wide.css';

const COLUMNS = ['wx-c1', 'wx-c2', 'wx-c3', 'wx-c4', 'wx-c5', 'wx-c6', 'wx-c7', 'wx-c8'] as const;

/**
 * The checks made in this browser on a laptop: a ruled table, most recent first, on the left, and on the right the
 * picture of the picked check with its limits and headline, and the way into it. `?sel=` picks the row; with none,
 * the newest. A check with no model has no count: it judged nothing.
 */
export function ChecksWide(props: { runs: CheckRun[]; reportReady?: boolean }) {
  const { runs, reportReady } = props;
  const { t, w, lang } = useT();
  const q = useQuery();
  const projects = useProjectsOf(runs);
  const facts = listFacts(runs);
  const picked = facts.ordered.find((r) => r.id === q.get('sel')) ?? facts.ordered[0];
  if (!picked) return null;
  const view = resultOf(picked);
  const several = facts.projects.length > 1;
  const only = facts.projects.length === 1 ? facts.projects[0] : undefined;
  const noModel = view.state === 'no_model';
  const project = projects.get(picked.projectId);
  const columns = checksColumns(t);

  const left = (
    <>
      <Header {...(only ? { project: only.name } : {})} className="wx-hdr" />
      <h1 className="answer">{checksTitle(t)}</h1>
      <table className="tbl">
        <colgroup>
          {COLUMNS.map((c) => (
            <col key={c} className={c} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {columns.map((label, i) => (
              <th key={i} scope="col" {...(i >= 6 ? { className: 'r' } : {})}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {facts.ordered.map((run) => {
            const c = resultOf(run).counts;
            return (
              <tr key={run.id} {...(run.id === picked.id ? { 'aria-selected': 'true' as const } : {})}>
                <th scope="row">
                  <Link to={withQuery(paths.checks, { sel: run.id })}>{run.anchorId}</Link>
                  {several ? <span className="q">{plain(run.projectName)}</span> : null}
                </th>
                <td>{whenShort(run.createdAt, lang)}</td>
                <td>{sourceWords(run.source, t)}</td>
                {run.mode === 'standin' ? (
                  <td colSpan={3}>{noModelRow(t)}</td>
                ) : (
                  <>
                    <td>{run.model}</td>
                    <td>{ofWords(c.needPerson, c.total, t)}</td>
                    <td>{ofWords(c.decided, c.needPerson, t)}</td>
                  </>
                )}
                <td className="r">{seconds(run.durationMs)}</td>
                <td className="r">{rupees(run.costInr)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <AgentAccess />
    </>
  );

  const headline = noModel ? w(WORDS.noModelHead) : needWords(view.counts.needPerson, view.counts.total, lang);
  const rest = noModel ? w(WORDS.noModelRest) : restWords(picked, w);
  const right: ReactNode = (
    <>
      <ResultFigure
        run={picked}
        need={view.need.map((f) => f.n)}
        hrefFor={(n) => findingPath(paths.check(picked.id), n)}
        maxH="css"
        design={noModel ? 'on' : 'off'}
        {...(project ? { project } : {})}
      />
      <div className="gut">
        <h2 className="answer">{headline}</h2>
        <p className="rest">
          {sentences(rest).map((s, i) => (
            <Fragment key={i}>
              {i > 0 ? ' ' : null}
              <span>{s}</span>
            </Fragment>
          ))}
        </p>
      </div>
      {noModel ? null : <RunLine run={picked} className="gut" />}
    </>
  );

  const act = (
    <>
      {reportReady ? (
        <Button kind="paper" to={reportPath(picked.projectId)}>
          {dayReport(t)}
        </Button>
      ) : null}
      <Button to={paths.check(picked.id)}>{openThisCheck(t)}</Button>
    </>
  );

  return (
    <WidePage className="wx wx-checks" title={checksTitle(t)} pic={left} act={act} mainIn="pic">
      {right}
    </WidePage>
  );
}
