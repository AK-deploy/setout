import { type ReactNode, useEffect, useRef } from 'react';
import type { CheckRun } from '../../../shared/api';
import { type Finding, isDeviation, reviewOrder } from '../../../shared/findings';
import { useT } from '../lib/i18n';
import { jumpToFinding } from './Findings';
import { MarkerDisc } from './Marker';
import { Disclosure } from './Surface';
import { Provenance } from './Provenance';
import { StandInResultStamp } from './Stamp';
import { type StatusKind, StatusGlyph } from './Status';
import { useStatusText } from './status-words';
import { rupees } from './bits';

export function counts(run: CheckRun) {
  const flagged = run.findings.filter((f) => isDeviation(f.status));
  const unsure = run.findings.filter((f) => f.status === 'cannot_judge' || f.status === 'not_assessed');
  const needDecision = [...flagged, ...unsure.filter((f) => f.status === 'cannot_judge')].filter((f) => !f.decision).length;
  return { total: run.findings.length, matched: run.findings.filter((f) => f.status === 'as_designed').length, flagged: flagged.length, unsure: unsure.length, needDecision };
}

/** What still needs a look: anything that is not a clean match, and a match the model was barely sure of, until a person decides. */
function toLookAt(run: CheckRun): Finding[] {
  return reviewOrder(run.findings).filter((f) => (f.status !== 'as_designed' || f.handoff) && !f.decision);
}

/**
 * The result block above the findings, in the style of an error summary (docs/DESIGN.md 4.10): one box, a heading that
 * states the result, then one link per finding that needs a look, in review order, with the same wording as its row.
 * When it appears focus moves to it and the document title is prefixed with the state, so a screen reader and a
 * browser tab both say what came back. It is not inverted and not red: the handoff stays the loudest block.
 *
 *   <SummaryBlock run onJump? links? />   onJump(n) is called with the number a link points at (set your `active` state
 *   there). `links={false}` keeps the heading, the focus move and the title, for a screen whose list sits right below.
 *   <StatStrip run />, <RunRecord run />   the strip with its provenance line; the cost line and the audit disclosure.
 */
export function SummaryBlock({ run, onJump, links = true }: { run: CheckRun; onJump?: (n: number) => void; links?: boolean }) {
  const { t } = useT();
  const statusText = useStatusText();
  const ref = useRef<HTMLDivElement>(null);
  const items = toLookAt(run);
  const anyOpen = run.findings.some((f) => f.status !== 'as_designed');
  const heading =
    items.length > 0
      ? t(`${items.length} to look at`, `${items.length} को देखना है`)
      : anyOpen
        ? t('Every finding has a decision', 'हर नतीजे पर निर्णय हो चुका है')
        : t('No differences found in what was checked', 'जो जाँचा गया उसमें कोई अंतर नहीं मिला');

  useEffect(() => {
    ref.current?.focus();
  }, [run.id]);
  useEffect(() => {
    const before = document.title;
    document.title = `${heading}: ${before}`;
    return () => {
      document.title = before;
    };
  }, [heading]);

  return (
    <div className="result-summary" ref={ref} tabIndex={-1} role="region" aria-labelledby={`summary-${run.id}`}>
      <h2 id={`summary-${run.id}`} className="summary-heading">
        {heading}
      </h2>
      {links && items.length > 0 && (
        <ul className="summary-links">
          {items.map((f) => (
            <li key={f.n}>
              <a
                href={`#finding-${f.n}`}
                onClick={(e) => {
                  e.preventDefault();
                  onJump?.(f.n);
                  jumpToFinding(f.n);
                }}
              >
                <MarkerDisc n={f.n} />
                <span className="summary-label">{f.label}</span>
              </a>
              <span className="summary-status">{statusText(f.status)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** One cell of the strip: a label with its glyph, the numeral and a unit line. A zero keeps its cell and shows an empty outline. */
function Cell({ kind, label, unit, value, children }: { kind: StatusKind | 'person'; label: string; unit: string; value: number; children?: ReactNode }) {
  return (
    <div className={`stat${value === 0 ? ' zero' : ''}`}>
      <dt>
        {value === 0 ? (
          <svg className="glyph" viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" focusable="false">
            <rect x="2" y="2" width="16" height="16" />
          </svg>
        ) : kind === 'person' ? (
          <svg className="glyph" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false">
            <rect x="3" y="3" width="14" height="14" fill="currentColor" />
          </svg>
        ) : (
          <StatusGlyph kind={kind} />
        )}
        <span>{label}</span>
      </dt>
      <dd>
        <span className="stat-read">{children ?? <span className="stat-num">{value}</span>}</span>
        <span className="stat-unit">{unit}</span>
      </dd>
    </div>
  );
}

/**
 * The stat strip (docs/DESIGN.md 4.10): four cells in one shared 2 px ink border. The first is a pair read as one
 * number, `6 of 9`, with the line `match the drawing`; the others are single counts. 2 by 2 at 360 px. A zero is
 * shown as 0 with an empty-outline glyph, never hidden. A provenance line says what was compared, with a Sample tag
 * when the pictures are simulated.
 */
export function StatStrip({ run }: { run: CheckRun }) {
  const { t, lang } = useT();
  const c = counts(run);
  const simulated = run.source === 'virtual';
  return (
    <div className="stats-wrap">
      <dl className="stats">
        <Cell kind="as_designed" label={t('Match', 'सही')} unit={t('match the drawing', 'ड्रॉइंग से मेल खाते हैं')} value={c.matched}>
          {lang === 'hi' ? <span className="stat-of">{`${c.total} में से `}</span> : null}
          <span className="stat-num">{c.matched}</span>
          {lang === 'hi' ? null : <span className="stat-of">{` of ${c.total}`}</span>}
        </Cell>
        <Cell kind="different" label={t('Differ', 'अलग')} unit={t('differ from the drawing', 'ड्रॉइंग से अलग')} value={c.flagged} />
        <Cell kind="cannot_judge" label={t('Can’t judge', 'तय नहीं')} unit={t('from this photo', 'इस फ़ोटो से')} value={c.unsure} />
        <Cell kind="person" label={t('Need a person', 'इंसान की ज़रूरत')} unit={t('to confirm on site', 'साइट पर पुष्टि के लिए')} value={c.needDecision} />
      </dl>
      <div className="stats-prov">
        <Provenance label={t('Compared', 'मिलान किया')}>
          {simulated ? t('the simulated site view with the drawing from the same spot', 'नक़ली साइट के दृश्य को उसी जगह के ड्रॉइंग से') : t('the site photo with the drawing from the same spot', 'साइट की फ़ोटो को उसी जगह के ड्रॉइंग से')}
          {simulated && (
            <>
              {' '}
              <span className="tag-sample">{t('Sample', 'नमूना')}</span>
            </>
          )}
        </Provenance>
      </div>
    </div>
  );
}

/** What the check cost and how long it took, then the audit record behind a disclosure. */
export function RunRecord({ run }: { run: CheckRun }) {
  const { t } = useT();
  return (
    <>
      <Provenance label={t('This check', 'यह जाँच')}>
        <span className="mono">{(run.durationMs / 1000).toFixed(1)} s</span>, <span className="mono">{rupees(run.costInr)}</span>, <span className="mono">{run.usage.calls}</span> {t('model calls', 'मॉडल कॉल')}
      </Provenance>
      <Disclosure title={t('The record of this check', 'इस जाँच का रिकॉर्ड')} defaultOpen={false}>
        <dl className="audit">
          <dt>{t('Check id', 'जाँच आईडी')}</dt>
          <dd className="mono">{run.id}</dd>
          <dt>{t('Received', 'प्राप्त')}</dt>
          <dd>{new Date(run.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'medium' })}</dd>
          <dt>{t('Model', 'मॉडल')}</dt>
          <dd className="mono">{run.model}</dd>
          <dt>{t('Tokens', 'टोकन')}</dt>
          <dd>
            <span className="mono">{run.usage.inputTokens.toLocaleString('en-IN')}</span> {t('in', 'अंदर')}, <span className="mono">{run.usage.outputTokens.toLocaleString('en-IN')}</span> {t('out', 'बाहर')}
          </dd>
          <dt>{t('Estimated cost', 'अनुमानित लागत')}</dt>
          <dd className="mono">
            {rupees(run.costInr)} (US${run.costUsd.toFixed(4)})
          </dd>
          <dt>{t('App version', 'ऐप संस्करण')}</dt>
          <dd className="mono">{run.appVersion}</dd>
          <dt>{t('SHA-256 of the photo', 'फ़ोटो का SHA-256')}</dt>
          <dd className="hash">{run.hashes.photo}</dd>
          <dt>{t('SHA-256 of the design', 'डिज़ाइन का SHA-256')}</dt>
          <dd className="hash">{run.hashes.design}</dd>
          {run.warnings.length > 0 && (
            <>
              <dt>{t('Repairs to the model’s answer', 'मॉडल के उत्तर में सुधार')}</dt>
              <dd>
                <ul>
                  {run.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              </dd>
            </>
          )}
        </dl>
      </Disclosure>
    </>
  );
}

/**
 * The result of a check, top to bottom: the stand-in stamp when no model answered, the summary block, the stat strip
 * with its provenance line, then what the check cost and the record. The pieces are exported so a screen can place
 * them itself (SummaryBlock above the findings, StatStrip beside the pictures).
 */
export function RunSummary({ run, onJump, standIn = true }: { run: CheckRun; onJump?: (n: number) => void; standIn?: boolean }) {
  return (
    <div className="run-summary">
      {standIn && run.mode === 'standin' && <StandInResultStamp />}
      <SummaryBlock run={run} {...(onJump ? { onJump } : {})} />
      <StatStrip run={run} />
      <RunRecord run={run} />
    </div>
  );
}
