import { useEffect, useState, type ReactNode } from 'react';
import type { CheckRun } from '../../../../shared/api';
import { confidenceBand, type Finding } from '../../../../shared/findings';
import type { Project } from '../../../../shared/types';
import { WORDS } from '../../../../shared/words';
import { api } from '../../lib/api';
import { useT } from '../../lib/i18n';
import { jobWords } from '../start/jobs';
import { Confidence, FailureState, LoadingState, Plate, Row, Rows, Sheet, TitleBlock } from '../kit';
import { SentLines, sentRecord } from '../sending';
import { SEVERITY_SENTENCE, secondLookWords, useStatusText } from '../status-words';
import { basisConfidence, decidedBy } from '../unit/repair';
import { AgentFold } from './AgentFold';
import { CheckDetails } from './CheckDetails';
import { clock } from './format';
import type { JustMade } from './just-made';
import { findingMode, findingNames, findingPath, type ResultView } from './model';
import { plateKind } from './PlateStrip';
import { recordJson, recordRows } from './record';
import { detailsWord, personDecided, viewMark } from './sheet-words';
import { codeTableText, decidedWords, reasonText, sameFindingAsJson } from './text';
import './record.css';

type Loaded = { state: 'loading' } | { state: 'ready'; record: Record<string, unknown> } | { state: 'failed'; failure: unknown };

/**
 * The Details sheet: a ruled schedule of what the product keeps of a finding (or, with no finding, of a whole check), and
 * beside it the same finding as an agent receives it. Off the main path: it is reached only by the row 'Details'.
 * The JSON is the server's own object, read with `api.record`: while it loads or when it fails the panel says so and
 * shows no JSON, and the rows that rest on it are left out.
 */
export function RecordSheet(props: {
  run: CheckRun;
  view: ResultView;
  base: string;
  project?: Project;
  /** the finding whose record this is; absent: the record of the whole check */
  finding?: Finding;
  made?: JustMade;
  notice?: ReactNode;
}) {
  const { run, base, project, finding: f, made, notice } = props;
  const { t, w, lang } = useT();
  const statusText = useStatusText();
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' });
  const [turn, setTurn] = useState(0);
  const n = f?.n;

  useEffect(() => {
    if (n === undefined) return;
    let alive = true;
    setLoaded({ state: 'loading' });
    api.record(run.id, n).then(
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
  }, [run.id, n, turn]);

  const projectProp = project ? { project } : {};
  const checkRows = recordRows({ record: f && loaded.state === 'ready' ? loaded.record : undefined, run, ...projectProp, t, lang }).map(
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

  if (!f) {
    return (
      <Sheet
        className="rec"
        title={detailsWord(t)}
        h1={detailsWord(t)}
        field={
          <>
            <Rows as="dl" className="rec-rows" label={detailsWord(t)}>
              {checkRows.map(([label, value], i) => (
                <Row key={i} label={label} value={value} />
              ))}
            </Rows>
            <CheckDetails hrefFor={(k) => findingPath(base, k)} {...(run.source === 'virtual' && run.mode === 'live' && made ? { made } : {})} />
            <AgentFold />
            {notice}
          </>
        }
        foot={<TitleBlock back={base} title={detailsWord(t)} sub={jobWords({ id: run.projectId, name: run.projectName, place: '' }, lang).name} mark={run.anchorId} markName={viewMark(run.anchorId, t)} />}
      />
    );
  }

  const { what } = findingNames(f, lang);
  const assessed = f.status !== 'not_assessed';
  const band = confidenceBand(f.confidence);
  const looks = secondLookWords(f);
  const reason = reasonText(f, lang);
  const cm = run.view?.outlineErrorCm;
  const why = codeTableText(f.why, lang);

  const rows: (readonly [ReactNode, ReactNode])[] = [];
  if (assessed) {
    rows.push([
      w(WORDS.confidence),
      <>
        <Confidence steps={band === 'high' ? 3 : band === 'medium' ? 2 : 1} agree={f.secondLook === 'agreed'} name={w(basisConfidence(f))} /> <span className="fig">{f.confidence.toFixed(2)}</span>
      </>,
    ]);
  }
  if (looks) rows.push([w(WORDS.secondLook), t(looks[0], looks[1])]);
  if (assessed) {
    rows.push([
      w(WORDS.decidedBy).replace(/:$/, ''),
      <>
        {w(decidedBy(f))}
        {reason ? (
          <span className="rec-line" lang={reason.lang}>
            {reason.text}
          </span>
        ) : null}
      </>,
    ]);
  }
  if (findingMode(f) === 'pass') {
    rows.push([
      statusText(f.status),
      <>
        {w(WORDS.passSeen)}
        {typeof cm === 'number' ? ` ${w(WORDS.passOutline, { cm: Math.round(cm) })}` : ''}
      </>,
    ]);
  }
  if (f.note) rows.push([w(WORDS.saidModel, { model: run.model }).replace(/:$/, ''), <q lang="en">{f.note}</q>]);
  if (f.severity !== 'none') {
    rows.push([
      w(WORDS.saidTable).replace(/:$/, ''),
      <>
        {t(...SEVERITY_SENTENCE[f.severity])}{' '}
        <span lang={why.lang}>{why.text}</span>
        {f.reference
          .split('; ')
          .filter((x) => x.length > 0)
          .map((s) => {
            const c = codeTableText(s, lang);
            return (
              <span key={s} className="rec-line" lang={c.lang}>
                {c.text}
              </span>
            );
          })}
      </>,
    ]);
  }
  if (f.decision) rows.push([personDecided(t), `${decidedWords(f.decision, t)}${f.decision.verdict === 'dismissed' ? ` ${clock(f.decision.at)}` : ''}`]);
  for (const row of checkRows) rows.push(row);

  const field = (
    <>
      <Rows as="dl" className="rec-rows" label={detailsWord(t)}>
        {rows.map(([label, value], i) => (
          <Row key={i} label={label} value={value} />
        ))}
      </Rows>
      {sentRecord(run.id, f.n) ? <SentLines key={f.n} run={run} n={f.n} /> : null}
      {notice}
    </>
  );

  const panel = (
    <section className="rec-json">
      <p className="t-min">{sameFindingAsJson(t)}</p>
      {loaded.state === 'loading' ? <LoadingState /> : null}
      {loaded.state === 'failed' ? <FailureState failure={loaded.failure} onRetry={() => setTurn((v) => v + 1)} /> : null}
      {loaded.state === 'ready' ? <pre lang="en">{recordJson(loaded.record)}</pre> : null}
    </section>
  );

  const foot = <TitleBlock back={findingPath(base, f.n)} title={detailsWord(t)} sub={what} mark={<Plate n={f.n} kind={plateKind(f)} />} />;

  return <Sheet className="rec" title={detailsWord(t)} h1={detailsWord(t)} field={field} panel={panel} foot={foot} />;
}
