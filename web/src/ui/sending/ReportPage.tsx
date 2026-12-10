import { useEffect, useState } from 'react';
import { wordedLanguage } from '../../../../shared/languages';
import { messageDate, reportMessage } from '../../../../shared/messages';
import { api } from '../../lib/api';
import { useT } from '../../lib/i18n';
import { navigate, paths } from '../../lib/router';
import { recall } from '../../lib/session';
import { jobWords } from '../start/jobs';
import { FailureState, LoadingState, Notice, Sheet, TitleBlock } from '../kit';
import { CrewLanguage, DraftField, DraftNote, EditKey, SendKeys, useDraftText } from './Draft';
import { sendingLinks } from './links';
import { localDay } from './when';
import './sheet.css';

export type ReportReply = Awaited<ReturnType<typeof api.report>>;

/** The day report as the crew will read it: the server's report laid out by messages.md. */
export function composeReport(reply: ReportReply): string {
  return reportMessage({
    language: reply.language,
    project: reply.project,
    day: reply.day,
    report: reply.report,
    simulated: reply.facts.virtualChecks > 0,
  });
}

/**
 * The day report of one project. `day` is the day asked for in the address (today when absent); `projectName` lets the
 * header show the project before the reply arrives; `initial` is a report already in hand.
 */
export function ReportPage(props: { projectId: string; day?: string; projectName?: string; initial?: ReportReply }) {
  const { projectId, projectName, initial } = props;
  const { t, lang } = useT();

  const [language, setLanguage] = useState<string>(() => recall<string>('crewLanguage') ?? 'en');
  const [day, setDay] = useState<string>(() => props.day ?? localDay());
  const [held, setHeld] = useState<{ projectId: string; reply: ReportReply } | undefined>(initial && { projectId, reply: initial });
  const [failure, setFailure] = useState<unknown>(undefined);
  const [attempt, setAttempt] = useState(0);

  // A report asked for another project is never shown.
  const reply = held?.projectId === projectId ? held.reply : undefined;
  const draft = useDraftText(reply ? composeReport(reply) : '');

  const replyDay = reply?.day;
  const replyLanguage = reply?.language;
  useEffect(() => {
    // The person's text is kept: nothing is drafted over it.
    if (draft.edited || draft.editing) return;
    if (replyDay === day && replyLanguage === language) return;
    let cancelled = false;
    setFailure(undefined);
    api
      .report({ projectId, language, day, tzOffsetMinutes: new Date().getTimezoneOffset() })
      .then((r) => {
        if (!cancelled) setHeld({ projectId, reply: r });
      })
      .catch((e: unknown) => {
        if (!cancelled) setFailure(e);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, day, language, draft.edited, draft.editing, attempt]);

  const title = t('Day report', 'दिन की रिपोर्ट');
  const ready = reply !== undefined && failure === undefined && ((reply.day === day && reply.language === language) || draft.edited);
  const messageLang = reply === undefined ? language : reply.by === 'model' ? reply.language : wordedLanguage(reply.language);

  // The address stays true to the day shown.
  const pick = (next: string) => {
    setDay(next);
    navigate(sendingLinks.report(projectId, next), true, true);
  };

  const field = (
    <>
      <div className="sd-fields">
        <label className="fldl sd-date">
          <span className="lab">{t('Date', 'तारीख')}</span>
          <span className="fig">{messageDate(day, lang)}</span>
          <input
            className="sd-day"
            name="day"
            type="date"
            value={day}
            max={localDay()}
            onChange={(e) => {
              if (e.target.value) pick(e.target.value);
            }}
            onClick={(e) => {
              const input = e.currentTarget;
              if (typeof input.showPicker === 'function') input.showPicker();
            }}
          />
        </label>
        <CrewLanguage value={language} onChange={setLanguage} />
      </div>
      {failure !== undefined ? (
        <FailureState failure={failure} onRetry={() => setAttempt((a) => a + 1)} />
      ) : ready && reply ? (
        <>
          <EditKey editing={draft.editing} onToggle={draft.toggle} />
          <DraftField text={draft.text} lang={messageLang} label={title} editing={draft.editing} value={draft.value} onChange={draft.setValue} />
          <DraftNote failure={reply.failure} />
          {reply.withoutModel > 0 ? <Notice>{t(`No model: ${reply.withoutModel}`, `मॉडल नहीं जुड़ा: ${reply.withoutModel}`)}</Notice> : null}
        </>
      ) : (
        <LoadingState />
      )}
    </>
  );

  const shownProject = reply?.project ?? projectName;
  const foot = (
    <TitleBlock back={paths.checks} title={title} {...(shownProject ? { sub: jobWords({ id: projectId, name: shownProject, place: '' }, lang).name } : {})}>
      {ready ? <SendKeys text={draft.text} /> : null}
    </TitleBlock>
  );

  return <Sheet className="sd" title={title} h1={title} field={field} foot={foot} />;
}
