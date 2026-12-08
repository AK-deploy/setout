import { type ReactNode, useEffect, useMemo, useState } from 'react';
import type { CheckRun, Issue } from '../../../shared/api';
import { BRAND } from '../../../shared/brand';
import { type Finding, confidenceBand, countFindings } from '../../../shared/findings';
import { ApiFailure, api } from '../lib/api';
import { useT } from '../lib/i18n';
import { Link } from '../lib/router';
import { sessionId } from '../lib/session';
import { ActionBar } from './ActionBar';
import { Findings, jumpToFinding } from './Findings';
import { issueText } from './IssueDialog';
import { MarkerDisc, NumbersLegend } from './Marker';
import { ReportDialog } from './ReportDialog';
import { RunPictures } from './RunPictures';
import { RunRecord, SummaryBlock, counts } from './RunSummary';
import { SegmentedControl } from './SegmentedControl';
import { NotASurveyRow, SimulatedRow, StampBox, StandInResultRow } from './Stamp';
import { type StatusKind, StatusGlyph } from './Status';
import { Disclosure, Panel, Section } from './Surface';
import { Provenance } from './Provenance';
import { CONFIDENCE_BAND_TEXT } from './status-words';
import { Notice, SeverityChip, copyText, whatsappLink } from './bits';

const SOURCE: Record<CheckRun['source'], [string, string]> = {
  virtual: ['Virtual site', 'नक़ली साइट'],
  live: ['Live camera', 'लाइव कैमरा'],
  upload: ['Uploaded photo', 'अपलोड की गई फ़ोटो'],
};

function when(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

/** The glyph of a fact that is not a status: a square for "for a person", a grid of squares for the elements, and so on. */
type FactKind = StatusKind | 'person' | 'elements' | 'looks' | 'band';
function FactGlyph({ kind }: { kind: FactKind }) {
  if (kind !== 'person' && kind !== 'elements' && kind !== 'looks' && kind !== 'band') return <StatusGlyph kind={kind} />;
  return (
    <svg className="glyph" viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="miter" aria-hidden="true" focusable="false">
      {kind === 'person' && <rect x="3" y="3" width="14" height="14" fill="currentColor" />}
      {kind === 'elements' && (
        <>
          <rect x="2" y="2" width="6" height="6" />
          <rect x="12" y="2" width="6" height="6" />
          <rect x="2" y="12" width="6" height="6" />
          <rect x="12" y="12" width="6" height="6" />
        </>
      )}
      {kind === 'looks' && (
        <>
          <rect x="1.5" y="5" width="9" height="10" />
          <rect x="9.5" y="5" width="9" height="10" />
        </>
      )}
      {kind === 'band' && (
        <>
          <rect x="2" y="7" width="16" height="6" />
          <path d="M10 4v12" />
        </>
      )}
    </svg>
  );
}

/** What a person still has to look at in one check: the findings that need a person and carry no decision yet. */
function forAPerson(run: CheckRun): number {
  const c = countFindings(run.findings);
  return c.needPerson - c.decided;
}

function Chevron() {
  return (
    <svg className="chevron" viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="miter" aria-hidden="true" focusable="false">
      <path d="M7.5 4l6 6-6 6" />
    </svg>
  );
}

/** The tally of one check in words, each with the glyph of its status. A check with nothing wrong says so in words too. */
function Tally({ run }: { run: CheckRun }) {
  const { t } = useT();
  const by = (k: Finding['status']) => run.findings.filter((f) => f.status === k).length;
  const person = forAPerson(run);
  const differs = by('different');
  const rows: { kind: StatusKind | 'person'; n: number; text: string }[] = [
    { kind: 'missing', n: by('missing'), text: t('not built', 'नहीं बना') },
    { kind: 'shifted', n: by('shifted'), text: t('out of position', 'जगह से हटा') },
    { kind: 'different', n: differs, text: differs === 1 ? t('differs', 'अलग') : t('differ', 'अलग') },
    { kind: 'cannot_judge', n: by('cannot_judge'), text: t('cannot judge', 'तय नहीं हो सका') },
    { kind: 'person', n: person, text: t('for a person', 'इंसान के लिए') },
  ];
  const shown = rows.filter((r) => r.n > 0);
  if (shown.length === 0) {
    return (
      <span className="tally">
        <span className="tally-item quiet">
          <StatusGlyph kind="as_designed" />
          <span>{t(`All ${run.findings.length} show no difference`, `सभी ${run.findings.length} में कोई अंतर नहीं दिखा`)}</span>
        </span>
      </span>
    );
  }
  return (
    <span className="tally">
      {shown.map((r) => (
        <span key={r.kind} className="tally-item">
          <FactGlyph kind={r.kind} />
          <span>
            <span className="mono">{r.n}</span> {r.text}
          </span>
        </span>
      ))}
    </span>
  );
}

function SavedIssue({ issue }: { issue: Issue }) {
  const { t } = useT();
  const [copied, setCopied] = useState(false);
  const text = issueText(issue);
  return (
    <li className="issue">
      <h3>{issue.title}</h3>
      <div className="chips">
        <SeverityChip severity={issue.severity} />
        <span className="fine">
          {issue.location}, {when(issue.createdAt)}
          {issue.assignee ? `, ${issue.assignee}` : ''}
        </span>
      </div>
      <p>{issue.description}</p>
      <p>
        <strong>{t('Action', 'कार्रवाई')}:</strong> {issue.action}
      </p>
      <div className="actions">
        <a className="btn whatsapp" href={whatsappLink(text)} target="_blank" rel="noreferrer noopener">
          {t('Send on WhatsApp', 'WhatsApp पर भेजें')}
        </a>
        <button type="button" className="btn ghost" onClick={async () => setCopied(await copyText(text))}>
          {copied ? t('Copied', 'कॉपी हो गया') : t('Copy issue', 'कॉपी करें')}
        </button>
        <Link className="btn ghost" to={`/checks/${issue.runId}`}>
          {t('Open its check', 'इसकी जाँच खोलें')}
        </Link>
      </div>
    </li>
  );
}

/** A label, its mono value and a 48 px Copy button, as one ruled row. */
function CopyRow({ label, value, copyLabel }: { label: string; value: string; copyLabel: string }) {
  const { t } = useT();
  const [copied, setCopied] = useState(false);
  return (
    <div className="copy-row">
      <div className="copy-text">
        <span className="copy-label">{label}</span>
        <code className="copy-value">{value}</code>
      </div>
      <button type="button" className="btn ghost" onClick={async () => setCopied(await copyText(value))}>
        {copied ? t('Copied', 'कॉपी हो गया') : copyLabel}
      </button>
    </div>
  );
}

/**
 * What another agent needs to read this browser's checks over MCP: a ruled row, open on a laptop and collapsible on a
 * phone, with the endpoint in mono and a 48 px Copy button. The session id is the only thing that opens the checks, so
 * it is shown only when asked for, and the warning about it stays whole.
 */
function AgentAccess() {
  const { t } = useT();
  const [shown, setShown] = useState(false);
  const id = sessionId();
  const laptop = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(min-width: 641px)').matches, []);
  return (
    <Disclosure className="agent-access" title={t('Let an agent read these checks', 'किसी एजेंट को ये जाँचें पढ़ने दें')} defaultOpen={laptop}>
      <p className="agent-text">
        {t(
          'An agent connected to this server’s MCP endpoint can list these checks, read the site’s status against the drawings, draft issues and write the report. It needs this browser’s session id. Anyone who has the id can read these checks, so share it only with an agent you run.',
          'इस सर्वर के MCP एंडपॉइंट से जुड़ा एजेंट ये जाँचें देख सकता है, ड्रॉइंग के मुक़ाबले साइट की स्थिति पढ़ सकता है, इश्यू का मसौदा और रिपोर्ट बना सकता है। इसके लिए इस ब्राउज़र की सेशन आईडी चाहिए। जिसके पास यह आईडी है वह ये जाँचें पढ़ सकता है, इसलिए इसे सिर्फ़ अपने एजेंट को दें।',
        )}
      </p>
      <CopyRow label={t('MCP endpoint', 'MCP एंडपॉइंट')} value={`${location.origin}/mcp`} copyLabel={t('Copy endpoint', 'एंडपॉइंट कॉपी करें')} />
      {shown ? (
        <CopyRow label={t('Session id', 'सेशन आईडी')} value={id} copyLabel={t('Copy session id', 'सेशन आईडी कॉपी करें')} />
      ) : (
        <button type="button" className="btn ghost" onClick={() => setShown(true)}>
          {t('Show this browser’s session id', 'इस ब्राउज़र की सेशन आईडी दिखाएँ')}
        </button>
      )}
    </Disclosure>
  );
}

type Filter = 'all' | 'open' | 'person' | 'done';

/** The Checks list as a numbered ledger with four filters, the daily report as a pinned row, and the saved issues. */
export function Checks() {
  const { t } = useT();
  const [runs, setRuns] = useState<CheckRun[]>();
  const [issues, setIssues] = useState<Issue[]>([]);
  const [error, setError] = useState<string>();
  const [reportFor, setReportFor] = useState<string>();
  const [filter, setFilter] = useState<Filter>('all');

  useEffect(() => {
    Promise.all([api.checks(), api.issues()])
      .then(([r, i]) => {
        setRuns(r);
        setIssues(i);
      })
      .catch((e) => setError(e instanceof ApiFailure ? e.message : t('The checks could not be loaded.', 'जाँचें लोड नहीं हो सकीं।')));
  }, []);

  const waiting = (runs ?? []).reduce((n, r) => n + counts(r).needDecision, 0);
  const projects = [...new Map((runs ?? []).map((r) => [r.projectId, r.projectName])).entries()];

  // Every filter is derived from fields the run list already carries: the findings and their decisions.
  const isDone = (r: CheckRun) => counts(r).needDecision === 0 && forAPerson(r) === 0;
  const filters: Record<Filter, (r: CheckRun) => boolean> = { all: () => true, open: (r) => !isDone(r), person: (r) => forAPerson(r) > 0, done: isDone };
  const ordered = [...(runs ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const numbered = ordered.map((run, i) => ({ run, no: ordered.length - i }));
  const shown = numbered.filter((x) => filters[filter](x.run));
  const countOf = (f: Filter) => ordered.filter(filters[f]).length;
  const name: Record<Filter, string> = { all: t('All', 'सभी'), open: t('Open', 'बाक़ी'), person: t('For a person', 'इंसान के लिए'), done: t('Done', 'पूरी') };

  return (
    <main className="page checks-page">
      <header className="page-head">
        <div>
          <h1>{t('Checks', 'जाँचें')}</h1>
          <p>
            {runs === undefined
              ? ' '
              : runs.length === 0
                ? t('No checks yet from this browser.', 'इस ब्राउज़र से अभी कोई जाँच नहीं हुई।')
                : t(`${runs.length} check${runs.length === 1 ? '' : 's'} from this browser. ${waiting} finding${waiting === 1 ? '' : 's'} still need${waiting === 1 ? 's' : ''} your decision.`, `इस ब्राउज़र से ${runs.length} जाँच। ${waiting} नतीजे आपके फ़ैसले का इंतज़ार कर रहे हैं।`)}
          </p>
        </div>
      </header>
      {error && <Notice tone="error">{error}</Notice>}
      {runs?.length === 0 && (
        <div className="ledger-empty">
          <p className="ledger-empty-line">{t('Run a check on the virtual site to see how review works.', 'समीक्षा कैसे होती है, यह देखने के लिए नक़ली साइट पर एक जाँच चलाएँ।')}</p>
          <Link className="btn big" to="/site">
            {t('Try the virtual site', 'नक़ली साइट आज़माएँ')}
          </Link>
          <p className="fine">{t('A check compares a site photo with the drawing from the same spot and lists what differs.', 'जाँच में साइट की फ़ोटो को उसी जगह के ड्रॉइंग से मिलाया जाता है और जो अलग है उसकी सूची बनती है।')}</p>
        </div>
      )}
      {runs !== undefined && runs.length > 0 && (
        <>
          {projects.map(([id, projectName]) => (
            <div key={id} className="pinned-row">
              <div className="pinned-text">
                <h2>{t('Daily Progress Report', 'दैनिक प्रगति रिपोर्ट (DPR)')}</h2>
                <p className="fine">{t('Today’s checks written up for the site team.', 'आज की जाँचें साइट टीम के लिए लिखी हुई।')}</p>
              </div>
              <button type="button" className={projects.length > 1 ? 'btn ghost' : 'btn big'} onClick={() => setReportFor(id)}>
                {projects.length > 1 ? t(`Daily report · ${projectName}`, `दैनिक रिपोर्ट · ${projectName}`) : t('Write today’s site report', 'आज की साइट रिपोर्ट लिखें')}
              </button>
            </div>
          ))}
          <SegmentedControl
            className="ledger-filter"
            label={t('Show checks', 'जाँचें दिखाएँ')}
            value={filter}
            onChange={setFilter}
            options={(['all', 'open', 'person', 'done'] as const).map((f) => ({
              value: f,
              label: (
                <>
                  {name[f]} <span className="mono">{countOf(f)}</span>
                </>
              ),
            }))}
          />
          {shown.length === 0 ? (
            <p className="ledger-none">{t('No checks in this group.', 'इस समूह में कोई जाँच नहीं।')}</p>
          ) : (
            <ol className="ledger">
              {shown.map(({ run, no }) => {
                const c = counts(run);
                return (
                  <li key={run.id}>
                    <Link to={`/checks/${run.id}`} className="run-card ledger-row">
                      <span className="ledger-no mono" aria-hidden="true">
                        {String(no).padStart(2, '0')}
                      </span>
                      <span className="ledger-main">
                        <span className="ledger-name">
                          {run.projectName} <span className="mono ledger-view">{run.anchorId}</span>
                        </span>
                        <span className="ledger-when">
                          {when(run.createdAt)}, {t(...SOURCE[run.source])}
                          {run.mode === 'standin' && <span className="tag-sample">{t('No model: nothing was checked.', 'मॉडल नहीं: कुछ जाँचा नहीं गया।')}</span>}
                        </span>
                        {run.mode !== 'standin' && <Tally run={run} />}
                        {run.mode !== 'standin' && (
                          <span className={`ledger-state${c.needDecision > 0 ? ' need' : ''}`}>{c.needDecision > 0 ? t(`${c.needDecision} to decide`, `${c.needDecision} पर फ़ैसला बाक़ी`) : t('All reviewed', 'सबकी समीक्षा हो चुकी')}</span>
                        )}
                      </span>
                      <span className="ledger-chevron" aria-hidden="true">
                        <Chevron />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          )}
        </>
      )}
      {issues.length > 0 && (
        <Section title={t('Saved issues', 'सहेजे गए इश्यू')}>
          <ul className="issue-list">
            {issues.map((issue) => (
              <SavedIssue key={issue.id} issue={issue} />
            ))}
          </ul>
        </Section>
      )}
      <AgentAccess />
      {reportFor && <ReportDialog projectId={reportFor} onClose={() => setReportFor(undefined)} />}
    </main>
  );
}

/** One fact: its glyph and label at the left, the bold value at the right. */
function Fact({ kind, label, children }: { kind: FactKind; label: string; children: ReactNode }) {
  return (
    <div className="fact">
      <dt>
        <FactGlyph kind={kind} />
        <span>{label}</span>
      </dt>
      <dd>{children}</dd>
    </div>
  );
}

/**
 * The facts of a check (docs/DESIGN.md 4.10, K21): one panel with a 2 px ink border, label at the left and a bold value
 * at the right, a 2 px rule between groups, and last the row "Not covered" with the not-a-survey sentence. A zero shows
 * 0. The confidence band row counts findings by band with the thresholds of shared/findings.ts.
 */
export function FactsPanel({ run }: { run: CheckRun }) {
  const { t } = useT();
  const c = counts(run);
  const person = forAPerson(run);
  const agree = run.findings.filter((f) => f.secondLook === 'agreed').length;
  const disagree = run.findings.filter((f) => f.secondLook === 'disagreed' || f.secondLook === 'unsure').length;
  const bands = (['high', 'medium', 'low'] as const).map((b) => ({ b, n: run.findings.filter((f) => f.status !== 'not_assessed' && confidenceBand(f.confidence) === b).length }));
  const word = (b: 'high' | 'medium' | 'low') => t(CONFIDENCE_BAND_TEXT[b][0], CONFIDENCE_BAND_TEXT[b][1]);
  return (
    <Panel className="facts-panel">
      <h2 className="facts-title">{t('This check in numbers', 'इस जाँच के आँकड़े')}</h2>
      <dl className="facts-group">
        <Fact kind="elements" label={t('Elements checked', 'जाँचे गए हिस्से')}>
          <span className="mono">{c.total}</span>
        </Fact>
        <Fact kind="as_designed" label={t('No difference', 'अंतर नहीं')}>
          <span className="mono">{c.matched}</span>
        </Fact>
      </dl>
      <dl className="facts-group">
        <Fact kind="different" label={t('Differences', 'अंतर')}>
          <span className="mono">{c.flagged}</span>
        </Fact>
        <Fact kind="cannot_judge" label={t('Cannot judge', 'तय नहीं हो सका')}>
          <span className="mono">{c.unsure}</span>
        </Fact>
        <Fact kind="person" label={t('For a person', 'इंसान के लिए')}>
          <span className="mono">{person}</span>
        </Fact>
      </dl>
      <dl className="facts-group">
        <Fact kind="looks" label={t('Two looks agree', 'दोनों जाँच सहमत')}>
          <span className="mono">{agree}</span>
        </Fact>
        <Fact kind="looks" label={t('Two looks disagree', 'दोनों जाँच सहमत नहीं')}>
          <span className="mono">{disagree}</span>
        </Fact>
        <Fact kind="band" label={t('Confidence band', 'भरोसे का स्तर')}>
          <span className="band-counts">
            {bands.map(({ b, n }) => (
              <span key={b} className="band-count">
                {word(b)} <span className="mono">{n}</span>
              </span>
            ))}
          </span>
        </Fact>
      </dl>
      <dl className="facts-group facts-cover">
        <div className="fact stacked">
          <dt>
            <FactGlyph kind="not_assessed" />
            <span>{t('Not covered', 'जो शामिल नहीं')}</span>
          </dt>
          <dd className="cover-text">{t('Visual check, not a survey. Confirm on site before acting.', 'यह फ़ोटो से की गई जाँच है, सर्वे नहीं। कार्रवाई से पहले साइट पर पुष्टि करें।')}</dd>
        </div>
      </dl>
    </Panel>
  );
}

/** What was decided on this check, with the verdict and its time as recorded. Shown only when a decision exists. */
function DecisionLog({ run }: { run: CheckRun }) {
  const { t } = useT();
  const decided = run.findings.filter((f) => f.decision).sort((a, b) => (a.decision?.at ?? '').localeCompare(b.decision?.at ?? ''));
  if (decided.length === 0) return null;
  return (
    <Section title={t('Decisions on this check', 'इस जाँच पर लिए गए निर्णय')} className="decision-log">
      <ol className="decision-list">
        {decided.map((f) => (
          <li key={f.n}>
            <a
              href={`#finding-${f.n}`}
              onClick={(e) => {
                e.preventDefault();
                jumpToFinding(f.n);
              }}
            >
              <MarkerDisc n={f.n} />
              <span className="decision-label">{f.label}</span>
            </a>
            <span className={`decided ${f.decision?.verdict}`}>
              <span className="decided-word">{f.decision?.verdict === 'confirmed' ? t('Confirmed in this browser', 'इस ब्राउज़र से पुष्टि हुई') : t('False alarm, off the day report', 'ग़लत चेतावनी, रिपोर्ट से बाहर')}</span>{' '}
              <span className="mono">{f.decision ? new Date(f.decision.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : ''}</span>
            </span>
          </li>
        ))}
      </ol>
    </Section>
  );
}

/**
 * One check (docs/DESIGN.md 5, K21, K38): the title with its id as text, the labels that apply in one box, the summary,
 * the facts panel (a 280 px rail on a laptop), FIG. 1 and FIG. 2, the findings with the one handoff block and the line
 * on what happens next, and the decision log. The same page prints: see the print rules under "Check page" in styles.css.
 */
export function CheckPage({ id }: { id: string }) {
  const { t } = useT();
  const [run, setRun] = useState<CheckRun>();
  const [error, setError] = useState<string>();
  const [active, setActive] = useState<number>();
  const [all, setAll] = useState(false);

  useEffect(() => {
    api
      .run(id)
      .then(setRun)
      .catch((e) => setError(e instanceof ApiFailure ? e.message : t('The check could not be loaded.', 'जाँच लोड नहीं हो सकी।')));
  }, [id]);

  if (error) {
    return (
      <main className="page narrow">
        <Notice tone="error">{error}</Notice>
        <p>{t('Checks are visible only in the browser that made them.', 'जाँच सिर्फ़ उसी ब्राउज़र में दिखती है जिसने उसे बनाया।')}</p>
        <Link className="btn" to="/checks">
          {t('All checks', 'सभी जाँचें')}
        </Link>
      </main>
    );
  }
  if (!run) return <p className="page narrow" aria-busy="true">{t('Loading the check…', 'जाँच लोड हो रही है…')}</p>;

  const simulated = run.source === 'virtual';
  const standIn = run.mode === 'standin';

  return (
    <main className="page check-page">
      <p className="print-title">{t(`${BRAND.name} check report`, `${BRAND.name} जाँच रिपोर्ट`)}</p>
      <header className="page-head">
        <div>
          <p className="fine crumb">
            <Link to="/checks">{t('Checks', 'जाँचें')}</Link> ›
          </p>
          <h1>
            {run.projectName} <span className="mono check-view">{run.anchorId}</span>
          </h1>
          <p className="fine">
            {when(run.createdAt)}, {t(...SOURCE[run.source])}
          </p>
          <Provenance label={t('Check id', 'जाँच आईडी')} value={run.id} />
        </div>
        <Link className="btn ghost no-print" to={`/model/${run.projectId}`}>
          {t('See on the model', 'मॉडल पर देखें')}
        </Link>
      </header>
      {(simulated || standIn) && (
        <StampBox className="check-stamps">
          {simulated && <SimulatedRow />}
          {standIn && <StandInResultRow />}
        </StampBox>
      )}
      <div className="check-grid">
        <div className="check-summary">
          <SummaryBlock run={run} onJump={setActive} />
        </div>
        <section className="check-rail" aria-label={t('Facts of this check', 'इस जाँच के तथ्य')}>
          <FactsPanel run={run} />
          <ActionBar label={t('Print or save as PDF', 'छापें या PDF में सहेजें')} onClick={() => window.print()} />
        </section>
        <div className="check-main">
          <div className="check-figs">
            <label className="toggle compact no-print">
              <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
              {t(`Show all ${run.marks.length} outlines`, `सभी ${run.marks.length} रूपरेखाएँ दिखाएँ`)}
            </label>
            <div className="pair">
              <RunPictures run={run} kinds={['photo']} active={active} onActive={setActive} all={all} onAll={setAll} compact />
              <RunPictures run={run} kinds={['design']} active={active} onActive={setActive} all={all} onAll={setAll} compact />
            </div>
            <NumbersLegend />
            <p className="fine">{t('Each outline is where the drawing puts that element. Tap one to see its finding.', 'हर रूपरेखा वह जगह है जहाँ ड्रॉइंग उस हिस्से को रखती है। नतीजा देखने के लिए किसी पर टैप करें।')}</p>
          </div>
          <section className="check-findings" aria-labelledby="check-findings-h">
            <h2 id="check-findings-h">{t('Findings, most serious first', 'नतीजे, सबसे गंभीर पहले')}</h2>
            <div className="findings-flow">
              <Findings run={run} onRun={setRun} active={active} onActive={setActive} />
              <p className="next-line">{t('A person confirms each finding on site. This page is a record of the check, not an approval or a sign-off.', 'हर नतीजे की पुष्टि साइट पर कोई इंसान करेगा। यह पेज जाँच का रिकॉर्ड है, कोई मंज़ूरी या हस्ताक्षर नहीं।')}</p>
            </div>
          </section>
          <DecisionLog run={run} />
          <div className="no-print">
            <RunRecord run={run} />
          </div>
        </div>
      </div>
    </main>
  );
}
