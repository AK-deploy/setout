import type { CheckRun } from '../../../../shared/api';
import { plain } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { Link, paths } from '../../lib/router';
import { RingThumb } from '../draw';
import { Button, FootBand, Header, PhonePage } from '../kit';
import { AgentAccess } from './AgentAccess';
import { whenShort } from './format';
import { reportPath, resultOf, sheetName } from './model';
import { listFacts, useProjectsOf } from './projects';
import { checksTitle, checksTop, dayReport, madeWords, noModelRow, rowCount, thumbAlt } from './text';
import './checks.css';

/** The checks made in this browser as flat rows: a ringed picture, the sheet, when and how it was made, and what is left. */
export function ChecksPhone(props: { runs: CheckRun[]; reportReady?: boolean }) {
  const { runs, reportReady } = props;
  const { t, lang } = useT();
  const projects = useProjectsOf(runs);
  const facts = listFacts(runs);
  const several = facts.projects.length > 1;
  const newest = facts.ordered[0];
  const only = facts.projects.length === 1 ? facts.projects[0] : undefined;
  const foot = reportReady && newest ? <FootBand main={<Button to={reportPath(newest.projectId)}>{dayReport(t)}</Button>} /> : undefined;
  return (
    <PhonePage className="cl-page" title={checksTitle(t)} header={<Header project={only?.name} />} foot={foot}>
      <div className="gut">
        <h1 className="cl-sum">{checksTop(runs.length, facts.left, t)}</h1>
      </div>
      <ol>
        {facts.ordered.map((run) => {
          const view = resultOf(run);
          const sheet = sheetName(projects.get(run.projectId), run.anchorId, lang);
          return (
            <li key={run.id}>
              <Link className="cl-row" to={paths.check(run.id)}>
                <RingThumb run={run} need={view.need.map((f) => f.n)} width={108} alt={thumbAlt(sheet, t)} />
                <span>
                  <span className="cl-what">{sheet}</span>
                  {several ? <span className="q">{plain(run.projectName)}</span> : null}
                  <span className="q">
                    {whenShort(run.createdAt, lang)}, {madeWords(run.source, t)}
                  </span>
                  <span className="cl-n">{run.mode === 'standin' ? noModelRow(t) : rowCount(view.counts.needPerson, view.counts.decided, t)}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
      <AgentAccess />
    </PhonePage>
  );
}
