import { useEffect, useMemo, useState } from 'react';
import { plain, WORDS } from '../../../../shared/words';
import { ApiFailure } from '../../lib/api';
import { useT } from '../../lib/i18n';
import { useProject } from '../../lib/project';
import { paths } from '../../lib/router';
import { Answer, Button, FailureState, Header, LoadingState, More, NotFoundState, PhonePage, StateMessage, StatePage, TextButton, WidePage, useFrame } from '../kit';
import { REC, headline, recordTables, reportLists, type Cell, type RecordTable, type ReportList } from './recordData';
import type { ProjectRecordsResponse } from './unitApi';
import { unitApi } from './unitApi';
import './records.css';

type Loaded = { state: 'loading' } | { state: 'ready'; response: ProjectRecordsResponse } | { state: 'error'; failure: unknown };

/** The records of a project as the server links them. `again` loads them anew. */
function useRecords(projectId: string, again: number): Loaded {
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' });
  useEffect(() => {
    let alive = true;
    setLoaded({ state: 'loading' });
    unitApi
      .records(projectId)
      .then((response) => alive && setLoaded({ state: 'ready', response }))
      .catch((failure: unknown) => alive && setLoaded({ state: 'error', failure }));
    return () => {
      alive = false;
    };
  }, [projectId, again]);
  return loaded;
}

function CellText({ cell }: { cell: Cell }) {
  const { w } = useT();
  if (typeof cell === 'string') return <>{cell}</>;
  return (
    <>
      <span className="mark mark--none" aria-hidden="true" />
      {w(cell.none)}
    </>
  );
}

/** One ruled table. `limit` is how many rows show; all of them when it is left out. */
function Table({ table, limit }: { table: RecordTable; limit?: number }) {
  const { w } = useT();
  const rows = limit === undefined ? table.rows : table.rows.slice(0, limit);
  return (
    <table className="tbl" aria-label={w(REC[table.key])}>
      <thead>
        <tr>
          {table.heads.map((head, i) => (
            <th key={i} scope="col">
              {w(head)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id}>
            {row.cells.map((cell, i) =>
              i === 0 ? (
                <th key={i} scope="row">
                  <CellText cell={cell} />
                </th>
              ) : (
                <td key={i} className={typeof cell === 'string' ? undefined : 'rc-none'}>
                  <CellText cell={cell} />
                </td>
              ),
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** What the report could not link, one section per list that is not empty, under the report's own words. */
function Unlinked({ lists }: { lists: ReportList[] }) {
  const { w } = useT();
  return (
    <>
      {lists.map((list) => (
        <section key={list.key} className="rc-unl gut">
          <h2>
            <span className="mark mark--none" aria-hidden="true" />
            {list.heading ? w(list.heading) : <span lang="en">{list.key}</span>} <b>{list.ids.length}</b>
          </h2>
          <p>{list.ids.join(', ')}</p>
        </section>
      ))}
    </>
  );
}

function WideTable({ table }: { table: RecordTable }) {
  const { w } = useT();
  const [open, setOpen] = useState(false);
  const more = table.count > 2 && !open;
  return (
    <section className="rc-t">
      <div className="rc-t-head">
        <h2>{w(REC[table.key])}</h2>
        <b>{table.count}</b>
        {more ? <TextButton onClick={() => setOpen(true)}>{w(REC.all, { n: table.count })}</TextButton> : null}
      </div>
      <Table table={table} limit={open ? undefined : 2} />
    </section>
  );
}

export function RecordsPage({ projectId, response }: { projectId: string; response: ProjectRecordsResponse }) {
  const { lang, w } = useT();
  const frame = useFrame();
  const loaded = useProject(projectId);
  const project = loaded.state === 'ready' ? loaded.project : undefined;
  const tables = useMemo(() => (project ? recordTables(response, project, lang) : []), [response, project, lang]);
  const lists = useMemo(() => reportLists(response.report, lang), [response.report, lang]);
  const said = useMemo(() => headline(response.report), [response.report]);

  if (loaded.state === 'loading') return <StatePage><LoadingState /></StatePage>;
  if (!project) {
    const missing = loaded.state === 'error' && loaded.failure instanceof ApiFailure && loaded.failure.status === 404;
    return <StatePage>{missing ? <NotFoundState /> : <FailureState failure={loaded.state === 'error' ? loaded.failure : undefined} />}</StatePage>;
  }

  const answer = <Answer rest={w(said.rest)}>{w(said.answer)}</Answer>;
  // The sample job's path in the repository is not shown: the "Sample data" tag stands for it. A job that is not the sample keeps its source line.
  const file = response.sample ? null : <p className="q gut">{w(REC.file, { file: response.source })}</p>;
  const sample = response.sample ? <span className="rc-sample gut q">{w(WORDS.sample)}</span> : null;

  if (frame === 'phone') {
    return (
      <PhonePage title={plain(project.name)} header={<Header project={project.name} />}>
        {answer}
        {file}
        <Unlinked lists={lists} />
        {tables.map((table) => (
          <More key={table.key} className="gut rc-more" summary={`${w(REC[table.key])}, ${table.count}`}>
            <Table table={table} />
          </More>
        ))}
        {sample}
      </PhonePage>
    );
  }
  return (
    <WidePage
      className="rc-page"
      title={plain(project.name)}
      pic={
        <div className="rc-report">
          <Header project={project.name} />
          {answer}
          {file}
          <Unlinked lists={lists} />
          {sample}
        </div>
      }
    >
      <div className="rc-tables">
        {tables.map((table) => (
          <WideTable key={table.key} table={table} />
        ))}
      </div>
    </WidePage>
  );
}

/** `/records/:project`: the buyer's records as four tables, what could not be linked first. */
export function Records({ projectId }: { projectId: string }) {
  const { w } = useT();
  const [again, setAgain] = useState(0);
  const loaded = useRecords(projectId, again);

  if (loaded.state === 'loading') return <StatePage><LoadingState /></StatePage>;
  if (loaded.state === 'error') {
    const { failure } = loaded;
    if (failure instanceof ApiFailure && failure.status === 404 && failure.code === 'no_project') {
      return <StatePage><NotFoundState /></StatePage>;
    }
    if (failure instanceof ApiFailure && failure.status === 404 && failure.code === 'no_records') {
      return (
        <StatePage>
          <StateMessage
            lang="en"
            what={failure.message}
            action={
              <Button kind="paper" to={paths.records('plant-sample')}>
                {w(REC.loadSample)}
              </Button>
            }
          />
        </StatePage>
      );
    }
    return <StatePage><FailureState failure={failure} onRetry={() => setAgain((n) => n + 1)} /></StatePage>;
  }
  return <RecordsPage projectId={projectId} response={loaded.response} />;
}
