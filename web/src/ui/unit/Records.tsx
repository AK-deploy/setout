import { useEffect, useState } from 'react';
import { dayMonth } from '../../../../shared/records';
import { ApiFailure } from '../../lib/api';
import { useT } from '../../lib/i18n';
import { rememberJob, useProject } from '../../lib/project';
import { paths } from '../../lib/router';
import { FailureState, Key, LoadingState, NotFoundState, Pictogram, Sheet, StateMessage, StatePage, Tag, TitleBlock } from '../kit';
import { RuledSchedule } from '../start/RuledSchedule';
import { jobWords } from '../start/jobs';
import { REC, orderSchedule, type ScheduleRow } from './recordData';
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

function Yes() {
  const { w } = useT();
  return (
    <span className="ok" role="img" aria-label={w(REC.yes)}>
      <Pictogram name="tick" />
    </span>
  );
}

/** A record that is not there: the red-pen cross, in an empty tag, or bare where the column holds no tag. */
function Missing({ bare }: { bare?: boolean }) {
  const { w } = useT();
  if (bare) {
    return (
      <span className="no" role="img" aria-label={w(REC.none)}>
        <Pictogram name="cross" />
      </span>
    );
  }
  return (
    <Tag className="tag-sm tag-none" name={w(REC.none)}>
      <Pictogram name="cross" />
    </Tag>
  );
}

function ScheduleRowView({ row }: { row: ScheduleRow }) {
  const { lang, w } = useT();
  return (
    <tr>
      <th scope="row">
        <span className="fig">{row.order}</span>
        <span className="fig sub">{lang === 'hi' ? `लाइन ${row.line}` : `line ${row.line}`}</span>
      </th>
      <td>{row.unit !== undefined ? <Tag>{row.unit}</Tag> : <Missing />}</td>
      <td>
        {row.delivery ? (
          <>
            <span className="fig">{row.delivery.id}</span>
            <span className="fig sub">{dayMonth(row.delivery.day, lang)}</span>
          </>
        ) : (
          <Missing />
        )}
      </td>
      <td>
        {row.submittal ? (
          <>
            {row.submittal.revision !== undefined ? <Tag className="tag-sm">{row.submittal.revision}</Tag> : <Yes />}
            {row.submittal.approved ? null : (
              <span className="rec-status" lang="en">
                {row.submittal.status}
              </span>
            )}
          </>
        ) : (
          <Missing />
        )}
      </td>
      <td>{row.activity ? <Yes /> : <Missing bare />}</td>
    </tr>
  );
}

export function RecordsPage({ projectId, response }: { projectId: string; response: ProjectRecordsResponse }) {
  const { t, lang, w } = useT();
  const loaded = useProject(projectId);
  const project = loaded.state === 'ready' ? loaded.project : undefined;
  useEffect(() => {
    if (project) rememberJob({ id: project.id, name: project.name });
  }, [project?.id, project?.name]);

  if (loaded.state === 'loading') return <StatePage><LoadingState /></StatePage>;
  if (!project) {
    const missing = loaded.state === 'error' && loaded.failure instanceof ApiFailure && loaded.failure.status === 404;
    return <StatePage>{missing ? <NotFoundState /> : <FailureState failure={loaded.state === 'error' ? loaded.failure : undefined} />}</StatePage>;
  }

  const rows = orderSchedule(response);
  const names = jobWords(project, lang);
  const title = t('Records', 'रिकॉर्ड');
  const n = rows.length;
  return (
    <Sheet
      className="mx records"
      title={title}
      h1={title}
      field={
        <RuledSchedule
          className="rec"
          label={title}
          cols={5}
          colgroup={
            <>
              <col className="rec-c1" />
              <col className="rec-c2" />
              <col className="rec-c3" />
              <col className="rec-c4" />
              <col className="rec-c5" />
            </>
          }
          head={
            <>
              <th scope="col">{w(REC.order)}</th>
              <th scope="col">{w(REC.unit)}</th>
              <th scope="col">{w(REC.delivery)}</th>
              <th scope="col">{w(REC.submittalHead)}</th>
              <th scope="col">{w(REC.p6)}</th>
            </>
          }
        >
          {rows.map((row) => (
            <ScheduleRowView key={row.id} row={row} />
          ))}
        </RuledSchedule>
      }
      foot={<TitleBlock back={paths.home} title={title} sub={names.name} mark={n} markName={n === 1 ? w(REC.orderLine1) : w(REC.orderLines, { n })} />}
    />
  );
}

/** `/records/:project`: the buyer's order lines as one schedule. */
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
              <Key to={paths.records('plant-sample')}>{w(REC.loadSample)}</Key>
            }
          />
        </StatePage>
      );
    }
    return <StatePage><FailureState failure={failure} onRetry={() => setAgain((n) => n + 1)} /></StatePage>;
  }
  return <RecordsPage projectId={projectId} response={loaded.response} />;
}
