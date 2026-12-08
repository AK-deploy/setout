import { useEffect, useMemo, useState } from 'react';
import type { CheckRun, Issue } from '../../../shared/api';
import { type Finding, countFindings } from '../../../shared/findings';
import { ApiFailure, api } from '../lib/api';
import { useT } from '../lib/i18n';
import { Link, paths } from '../lib/router';
import { sessionId } from '../lib/session';
import { issueText } from './IssueDialog';
import { ReportDialog } from './ReportDialog';
import { counts } from './RunSummary';
import { SegmentedControl } from './SegmentedControl';
import { type StatusKind, StatusGlyph } from './Status';
import { Disclosure, Section } from './Surface';
import { Button, FailureState, LoadingState, StatePage } from './kit';
import { CheckResult, justMade, onlyThisBrowser, allChecks } from './result';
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

/**
 * One check: it is loaded here, and CheckResult shows the result or, with `?n=`, the finding. A check that cannot be
 * loaded is a state with its reason and a way on, never a page made from anything but the server's answer.
 */
export function CheckPage({ id }: { id: string }) {
  const { t } = useT();
  const [run, setRun] = useState<CheckRun>();
  const [failure, setFailure] = useState<unknown>();
  const [turn, setTurn] = useState(0);

  useEffect(() => {
    let alive = true;
    setFailure(undefined);
    api
      .run(id)
      .then((r) => alive && setRun(r))
      .catch((e: unknown) => alive && setFailure(e));
    return () => {
      alive = false;
    };
  }, [id, turn]);

  if (failure !== undefined) {
    const notFound = failure instanceof ApiFailure && failure.status === 404;
    return (
      <StatePage>
        <FailureState
          failure={failure}
          onRetry={() => setTurn((v) => v + 1)}
          todo={notFound ? onlyThisBrowser(t) : undefined}
          action={
            notFound ? (
              <Button kind="paper" to={paths.checks}>
                {allChecks(t)}
              </Button>
            ) : undefined
          }
        />
      </StatePage>
    );
  }
  if (!run) {
    return (
      <StatePage>
        <LoadingState />
      </StatePage>
    );
  }
  return <CheckResult run={run} onRun={setRun} base={paths.check(run.id)} made={justMade(run.id)} />;
}
