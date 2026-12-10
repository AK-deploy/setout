import { useEffect, useState } from 'react';
import type { CheckRun } from '../../../../shared/api';
import { isDeviation, type Finding } from '../../../../shared/findings';
import { wordedLanguage } from '../../../../shared/languages';
import { issueMessage } from '../../../../shared/messages';
import { api } from '../../lib/api';
import { useT } from '../../lib/i18n';
import { navigate } from '../../lib/router';
import { recall } from '../../lib/session';
import { jobWords } from '../start/jobs';
import { elementName, splitLabel, whereText } from '../../../../shared/words';
import { useProject } from '../../lib/project';
import { EvidencePair } from '../draw/EvidencePair';
import { FailureState, LoadingState, NotFoundState, Notice, Plate, Sheet, StatePage, TextField, TitleBlock } from '../kit';
import { CrewLanguage, DraftField, DraftNote, EditKey, SendKeys, useDraftText } from './Draft';
import { sendingLinks } from './links';
import { recordOpened } from './sent';
import { localDay } from './when';
import './sheet.css';

export type IssueReply = Awaited<ReturnType<typeof api.draftIssue>>;

/** The issue as the crew will read it: the drafted words laid out by messages.md. The draft's location is not used: line 2 already names the element and its place. */
export function composeIssue(run: CheckRun, finding: Finding, reply: IssueReply, assignee: string): string {
  return issueMessage({
    language: reply.language,
    project: run.projectName,
    day: localDay(new Date(run.createdAt)),
    finding,
    title: reply.draft.title,
    seen: reply.draft.description,
    action: reply.draft.action,
    assignee,
    simulated: run.source === 'virtual',
    checkId: run.id,
  });
}

/**
 * The issue for one finding. `place` is the header's second line, passed by the screen that owns the route. `initial`
 * is a draft already in hand; the page asks the server only when it is absent.
 */
export function IssuePage(props: { run: CheckRun; n: number; place?: string; initial?: IssueReply }) {
  const { run, n, place, initial } = props;
  const { t, lang } = useT();
  const loaded = useProject(run.projectId);
  const finding = run.findings.find((f) => f.n === n);
  // A finding has no issue when it was dismissed, when the element was not assessed, or when it is a pass (neither a deviation nor "cannot judge").
  const noIssue =
    finding !== undefined &&
    (finding.decision?.verdict === 'dismissed' || finding.status === 'not_assessed' || (!isDeviation(finding.status) && finding.status !== 'cannot_judge'));

  // A draft already in hand is for a language: the select starts there, so the page never shows a message for a language it does not name.
  const [language, setLanguage] = useState<string>(() => initial?.language ?? recall<string>('crewLanguage') ?? 'en');
  const [held, setHeld] = useState<{ n: number; reply: IssueReply } | undefined>(initial && { n, reply: initial });
  const [failure, setFailure] = useState<unknown>(undefined);
  const [assignee, setAssignee] = useState('');
  const [attempt, setAttempt] = useState(0);

  // A draft asked for another finding is never shown.
  const reply = held?.n === n ? held.reply : undefined;
  const draft = useDraftText(reply && finding ? composeIssue(run, finding, reply, assignee) : '');

  const replyLanguage = reply?.language;
  useEffect(() => {
    if (!finding || noIssue) return;
    // The person's text is kept: nothing is drafted over it.
    if (draft.edited || draft.editing) return;
    if (replyLanguage === language) return;
    let cancelled = false;
    setFailure(undefined);
    api
      .draftIssue(run.id, n, language)
      .then((r) => {
        if (!cancelled) setHeld({ n, reply: r });
      })
      .catch((e: unknown) => {
        if (!cancelled) setFailure(e);
      });
    return () => {
      cancelled = true;
    };
  }, [run.id, n, language, draft.edited, draft.editing, attempt]);

  // A finding with no issue goes to the finding.
  useEffect(() => {
    if (noIssue) navigate(sendingLinks.finding(run.id, n), true);
  }, [noIssue, run.id, n]);

  if (!finding) {
    return (
      <StatePage project={run.projectName} place={place}>
        <NotFoundState />
      </StatePage>
    );
  }
  if (noIssue) return null;

  const { what, where } = splitLabel(finding.label);
  const name = elementName(finding.kind, what, lang);
  const title = t('Issue for the crew', 'क्रू के लिए इश्यू');
  const ready = reply !== undefined && failure === undefined && (reply.language === language || draft.edited);
  const messageLang = reply === undefined ? language : reply.by === 'model' ? reply.language : wordedLanguage(reply.language);

  // WhatsApp is opened by the link itself, in a new tab. This browser notes that it was opened; the product never learns whether the message was sent.
  const opened = () => {
    recordOpened(run.id, n, new Date());
    setTimeout(() => navigate(sendingLinks.sent(run.id, n)), 300);
  };

  const head = (
    <>
      <Plate n={finding.n} kind={finding.status === 'cannot_judge' ? 'cj' : 'nb'} size="l" />
      <p className="sd-name">
        <span className="t-title">{name}</span>
        <span className="t-min">{whereText(where, lang)}</span>
      </p>
    </>
  );

  const field = (
    <>
      {loaded.state === 'ready' ? (
        <EvidencePair run={run} n={n} what={name} project={loaded.project} />
      ) : loaded.state === 'error' ? (
        <Notice alert>
          <span lang="en">{loaded.message}</span>
        </Notice>
      ) : null}
      {failure !== undefined ? (
        <FailureState failure={failure} onRetry={() => setAttempt((a) => a + 1)} />
      ) : ready && reply ? (
        <>
          <EditKey editing={draft.editing} onToggle={draft.toggle} />
          <DraftField text={draft.text} lang={messageLang} label={title} editing={draft.editing} value={draft.value} onChange={draft.setValue} />
          <DraftNote failure={reply.failure} />
        </>
      ) : (
        <LoadingState />
      )}
      <div className="sd-fields">
        <CrewLanguage value={language} onChange={setLanguage} />
        <TextField label={t('Assign to', 'किसे सौंपें')} shown name="assign" autoComplete="off" maxLength={80} value={assignee} onChange={setAssignee} />
      </div>
    </>
  );

  const foot = (
    <TitleBlock back={sendingLinks.finding(run.id, n)} title={title} sub={jobWords({ id: run.projectId, name: run.projectName, place: '' }, lang).name} mark={run.anchorId}>
      {ready ? <SendKeys text={draft.text} onOpened={opened} /> : null}
    </TitleBlock>
  );

  return <Sheet className="sd" title={title} h1={title} head={head} field={field} foot={foot} />;
}
