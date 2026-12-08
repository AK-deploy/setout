import { useState, type ReactNode } from 'react';
import type { CheckRun } from '../../../../shared/api';
import { needsPerson, type Finding } from '../../../../shared/findings';
import type { Project } from '../../../../shared/types';
import { LIMITS, sentences, WORDS } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { Link } from '../../lib/router';
import { EvidencePicture, KeyPlan, planGrid, planMarkOf, ringCaption, scaleOfRun, SiteDrawingSwitch, viewpointOfRun } from '../draw';
import { More, Plate, rupees, SaidByModel, SaidByTable, Strip } from '../kit';
import { SEVERITY_SENTENCE, secondLookWords, useConfidenceText, useStatusText } from '../status-words';
import { regionPx, shortHash, whenFull } from './format';
import { findingNames, findingPath, type ResultView } from './model';
import { codeTableText, reasonText, regionWords, sourceRowLabels, sourcesAndRecord } from './text';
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
 * outcome, the key plan, the evidence picture, the model's words, the code table's words and the sources. `children`
 * stand under the top block (the decided line, a failed decision).
 */
export function FindingBody(props: { run: CheckRun; finding: Finding; project?: Project; view: ResultView; base: string; children?: ReactNode }) {
  const { run, finding: f, project, view, base, children } = props;
  const { t, w, lang } = useT();
  const statusText = useStatusText();
  const confidenceText = useConfidenceText();
  const [which, setWhich] = useState<'site' | 'drawing'>('site');

  const { what, where } = findingNames(f, lang);
  const cannot = f.status === 'cannot_judge';
  const looks = secondLookWords(f);
  const element = project?.elements.find((e) => e.id === f.elementId);
  const plan =
    project && element ? (
      <KeyPlan {...planGrid(project)} mark={planMarkOf(element)} grid={element.grid} size={136} viewpoint={viewpointOfRun(run)} plain={!needsPerson(f)} />
    ) : null;

  const reason = reasonText(f, lang);
  const scale = scaleOfRun(run);
  const outline =
    f.status === 'as_designed' && typeof scale?.errorCm === 'number' ? w(WORDS.passOutline, { cm: Math.round(scale.errorCm) }) : undefined;

  const virtual = run.source === 'virtual';
  const hasPicture = run.marks.some((m) => m.n === f.n);
  const caption = ringCaption(run.source, scale, t) ?? (virtual ? t(...LIMITS.sim) : undefined);

  const labels = sourceRowLabels(t);
  const rows: [string, string][] = [[labels.element, f.elementId]];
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

      <div className="f-top gut" data-outcome={f.status}>
        <div>
          <h1 className="name">{what}</h1>
          <p className="q">{where}</p>
          <p className="outcome">
            {cannot ? <Plate n={f.n} cannot /> : null}
            {statusText(f.status)}
          </p>
          {f.status !== 'not_assessed' ? <p className="conf">{confidenceText(f.confidence)}</p> : null}
          {looks ? <p className="conf">{t(looks[0], looks[1])}</p> : null}
        </div>
        {plan}
      </div>

      {reason ? (
        <p className="f-line gut" lang={reason.lang}>
          {reason.text}
        </p>
      ) : null}
      {outline ? <p className="f-line gut">{outline}</p> : null}
      {children}

      {hasPicture ? (
        <figure>
          <EvidencePicture run={run} n={f.n} which={which} what={what} />
          <div className="f-switch gut">
            <SiteDrawingSwitch which={which} onChange={setWhich} />
          </div>
          {caption ? <figcaption className="f-cap q gut">{caption}</figcaption> : null}
        </figure>
      ) : null}

      {f.note ? (
        <SaidByModel model={run.model} lang="en" className="f-said gut">
          {f.note}
        </SaidByModel>
      ) : null}

      {why ? (
        <SaidByTable
          className="f-said gut"
          severity={t(...SEVERITY_SENTENCE[f.severity as 'high' | 'medium' | 'low'])}
          why={<span lang={why.lang}>{why.text}</span>}
          standard={f.reference
            .split('; ')
            .filter((s) => s.length > 0)
            .map((s) => {
              const c = codeTableText(s, lang);
              return (
                <span key={s} className="f-std" lang={c.lang}>
                  {c.text}
                </span>
              );
            })}
        />
      ) : null}

      <More className="gut f-end" summary={sourcesAndRecord(t)} rows={rows} />
    </>
  );
}
