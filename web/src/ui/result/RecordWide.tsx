import { useEffect, useState, type ReactNode } from 'react';
import type { CheckRun } from '../../../../shared/api';
import type { Finding } from '../../../../shared/findings';
import type { Project } from '../../../../shared/types';
import { WORDS } from '../../../../shared/words';
import { api } from '../../lib/api';
import { useT } from '../../lib/i18n';
import { Answer, Button, FailureState, Header, LoadingState, More, WidePage } from '../kit';
import { findingPath, recordPath, sheetName, type ResultView } from './model';
import { FindingRow, ResultFigure, RunLine } from './parts';
import { recordJson, recordRows } from './record';
import { needWords, restWords, sameFindingAsJson, sourceWords, sourcesAndRecord } from './text';
import './wide.css';

type Loaded = { state: 'loading' } | { state: 'ready'; record: Record<string, unknown> } | { state: 'failed'; failure: unknown };

/**
 * Where one finding came from, beside the JSON a tool returns for it. The JSON is the server's own object, read with
 * `api.record`: while it loads or when it fails, the page says so and shows no JSON, and the rows that rest on it are left out.
 */
export function RecordWide(props: { run: CheckRun; finding: Finding; project?: Project; view: ResultView; base: string; notice?: ReactNode }) {
  const { run, finding, project, view, base, notice } = props;
  const { t, w, lang } = useT();
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' });
  const [turn, setTurn] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoaded({ state: 'loading' });
    api.record(run.id, finding.n).then(
      (record) => {
        if (alive) setLoaded({ state: 'ready', record });
      },
      (failure: unknown) => {
        if (alive) setLoaded({ state: 'failed', failure });
      },
    );
    return () => {
      alive = false;
    };
  }, [run.id, finding.n, turn]);

  const projectProp = project ? { project } : {};
  const sheet = sheetName(project, run.anchorId, lang);
  const headline = needWords(view.counts.needPerson, view.counts.total, lang);
  const rows = recordRows({ record: loaded.state === 'ready' ? loaded.record : undefined, run, ...projectProp, t, lang }).map(
    (row) =>
      [
        row.label,
        Array.isArray(row.value) ? (
          row.value.map((line, i) => (
            <span key={i} className="rec-line" lang={row.lang}>
              {line}
            </span>
          ))
        ) : (
          <span lang={row.lang}>{row.value}</span>
        ),
      ] as const,
  );

  const left = (
    <>
      <Header project={run.projectName} place={sheet} className="wx-hdr" />
      <ResultFigure run={run} need={view.need.map((f) => f.n)} focus={[finding.n]} maxH={124} hrefFor={(n) => recordPath(base, n)} {...projectProp}>
        <p className="quiet wx-under">
          <span>{sourceWords(run.source, t)}</span>
        </p>
      </ResultFigure>
      <section className="wx-json">
        <h2>{sameFindingAsJson(t)}</h2>
        {loaded.state === 'loading' ? <LoadingState /> : null}
        {loaded.state === 'failed' ? <FailureState failure={loaded.failure} onRetry={() => setTurn((v) => v + 1)} /> : null}
        {loaded.state === 'ready' ? <pre lang="en">{recordJson(loaded.record)}</pre> : null}
      </section>
    </>
  );

  return (
    <WidePage
      className="wx wx-record"
      title={sourcesAndRecord(t)}
      pic={left}
      act={
        <Button kind="paper" to={findingPath(base, finding.n)}>
          {w(WORDS.back)}
        </Button>
      }
    >
      <Answer rest={restWords(view.counts.noDifference, w)}>{headline}</Answer>
      <RunLine run={run} className="gut" />
      <ol>
        <FindingRow finding={finding} to={findingPath(base, finding.n)} current {...projectProp} />
      </ol>
      <More className="wx-rec" open summary={sourcesAndRecord(t)} rows={rows} />
      {notice}
    </WidePage>
  );
}
