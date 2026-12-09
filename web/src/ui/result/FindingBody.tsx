import { Fragment, type ReactNode } from 'react';
import type { CheckRun } from '../../../../shared/api';
import { needsPerson, type Finding } from '../../../../shared/findings';
import type { Project } from '../../../../shared/types';
import { sentences, WORDS } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { Link } from '../../lib/router';
import { EvidencePair, KeyPlan, planGrid, planMarkOf, ringCaption, scaleOfRun, viewpointOfRun } from '../draw';
import { More, Plate, rupees, SaidByModel, SaidByTable, Strip } from '../kit';
import { SEVERITY_SENTENCE, useStatusText } from '../status-words';
import { BasisConfidence, decidedBy, PassRepaired } from '../unit/repair';
import { regionPx, shortHash, whenFull } from './format';
import { findingMode, findingNames, findingPath, type ResultView } from './model';
import { codeTableText, reasonText, regionWords, sourceRowLabels, sourcesAndRecord } from './text';
import { usePairHeight } from './pair-fit';
import './finding.css';

/** The arrow of the back control: two strokes in the current ink. */
function BackArrow() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M14 4 L6 12 L14 20" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6 12 H21" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

/**
 * One finding on the phone, for the `<main>` of its page: back and the numbers that need a person, the element with its
 * outcome, its confidence and its second look, the key plan, the site and the drawing side by side, the model's words,
 * the rule table's words and the sources. `children` stand under the top block (the decided line, a failed decision).
 */
export function FindingBody(props: { run: CheckRun; finding: Finding; project?: Project; view: ResultView; base: string; children?: ReactNode }) {
  const { run, finding: f, project, view, base, children } = props;
  const { t, w, lang } = useT();
  const statusText = useStatusText();
  const h = usePairHeight([f.n, lang, run.id]);

  const { what, where } = findingNames(f, lang);
  const cannot = f.status === 'cannot_judge';
  const pass = findingMode(f) === 'pass';
  const element = project?.elements.find((e) => e.id === f.elementId);
  const plan =
    project && element ? (
      <KeyPlan {...planGrid(project)} mark={planMarkOf(element)} grid={element.grid} size={128} viewpoint={viewpointOfRun(run)} plain={!needsPerson(f)} />
    ) : null;

  const reason = reasonText(f, lang);
  const scale = scaleOfRun(run);

  const virtual = run.source === 'virtual';
  const hasPicture = run.marks.some((m) => m.n === f.n);
  const caption = ringCaption(run.source, scale, t);
  const showsBasis = !pass && f.status !== 'not_assessed';

  const labels = sourceRowLabels(t);
  const rows: [ReactNode, ReactNode][] = [];
  if (showsBasis) rows.push([w(WORDS.decidedBy).replace(/:$/, ''), w(decidedBy(f))]);
  for (const s of f.reference.split('; ').filter((x) => x.length > 0)) {
    const c = codeTableText(s, lang);
    rows.push([labels.standard, <span lang={c.lang}>{c.text}</span>]);
  }
  rows.push([labels.element, f.elementId]);
  if (f.box && !virtual) rows.push([labels.region, regionWords(regionPx(f.box, run.width, run.height), t)]);
  rows.push([virtual ? labels.picture : labels.photoSha, shortHash(run.hashes.photo)]);
  rows.push([labels.model, run.model], [labels.time, whenFull(run.createdAt, lang)], [labels.cost, rupees(run.costInr)]);

  const why = f.severity === 'none' ? undefined : codeTableText(cannot ? (sentences(f.why)[0] ?? f.why) : f.why, lang);

  return (
    <>
      <div className="f-nav">
        <Link className="f-back" to={base} aria-label={w(WORDS.back)}>
          <BackArrow />
        </Link>
        {view.need.length > 0 ? (
          <div className="f-strip">
            <Strip
              items={view.need.map((g) => ({ n: g.n, cannot: g.status === 'cannot_judge' }))}
              current={view.need.some((g) => g.n === f.n) ? f.n : undefined}
              to={(n) => findingPath(base, n)}
            />
          </div>
        ) : null}
      </div>

      <div className="elem f-top gut" data-outcome={f.status}>
        <div>
          <h1 className="name">{what}</h1>
          <p className="q">{where}</p>
          {pass ? null : (
            <p className="outcome">
              {cannot ? <Plate n={f.n} cannot /> : null}
              {statusText(f.status)}
            </p>
          )}
          {showsBasis ? <BasisConfidence finding={f} /> : null}
        </div>
        {plan}
      </div>
      {pass ? (
        <div className="gut">
          <PassRepaired run={run} finding={f} />
        </div>
      ) : null}

      {reason ? (
        <p className="f-line gut" lang={reason.lang}>
          {reason.text}
        </p>
      ) : null}
      {children}

      {hasPicture ? (
        <figure>
          <EvidencePair run={run} n={f.n} what={what} height={h} />
          {caption ? (
            <figcaption className="ev-cap gut">
              {sentences(caption).map((x, i) => (
                <Fragment key={i}>
                  {i > 0 ? ' ' : null}
                  <span>{x}</span>
                </Fragment>
              ))}
            </figcaption>
          ) : null}
        </figure>
      ) : null}

      {f.note ? (
        <SaidByModel tight className="gut" model={run.model} lang="en">
          {f.note}
        </SaidByModel>
      ) : null}

      {why ? (
        <SaidByTable
          tight
          className="gut"
          severity={t(...SEVERITY_SENTENCE[f.severity as 'high' | 'medium' | 'low'])}
          why={<span lang={why.lang}>{why.text}</span>}
          standard={f.reference
            .split('; ')
            .filter((x) => x.length > 0)
            .map((x) => x.replace(/\s*\(.*\)$/, ''))
            .join(', ')}
        />
      ) : null}

      <More className="gut more--end" summary={sourcesAndRecord(t)} rows={rows} />
    </>
  );
}
