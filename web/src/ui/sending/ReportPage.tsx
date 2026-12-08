import { useEffect, useState } from 'react';
import { wordedLanguage } from '../../../../shared/languages';
import { messageDate, reportMessage } from '../../../../shared/messages';
import { api } from '../../lib/api';
import { useT } from '../../lib/i18n';
import { navigate } from '../../lib/router';
import { recall } from '../../lib/session';
import { FailureState, Field, Header, LoadingState, Notice, PhonePage } from '../kit';
import { CrewLanguageField, DraftField, EditButton, SendFoot, WrittenBy, useDraftText } from './Draft';
import { sendingLinks } from './links';
import { localDay } from './when';

// What differs from the reference page (report-phone.html), for the reader of this code:
// - the data comes from api.report, not from sample data, so "Sample data" is not shown;
// - the message text is the one of W/final/words/messages.md section 2;
// - the weather and labour of the old dialog are not asked: neither the reference page nor messages.md has a place for them;
// - nothing is recorded after "Send on WhatsApp": the design has a sent state for a finding only.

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

  return (
    <PhonePage title={title} header={<Header project={reply?.project ?? projectName} />} foot={ready ? <SendFoot text={draft.text} /> : undefined}>
      <div className="gut">
        <div className="sd-top">
          <h1>{title}</h1>
          {ready ? <EditButton editing={draft.editing} onToggle={draft.toggle} /> : null}
        </div>
        <div className="sd-fields">
          <Field label={t('Date', 'तारीख')} className="sd-date">
            <b>{messageDate(day, lang)}</b>
            <input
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
          </Field>
          <CrewLanguageField value={language} onChange={setLanguage} />
        </div>
        {failure !== undefined ? (
          <FailureState failure={failure} onRetry={() => setAttempt((a) => a + 1)} />
        ) : ready && reply ? (
          <>
            <DraftField text={draft.text} lang={messageLang} label={title} editing={draft.editing} value={draft.value} onChange={draft.setValue} />
            <WrittenBy by={reply.by} model={reply.model} failure={reply.failure} />
            {reply.withoutModel > 0 ? <Notice>{t(`No model: ${reply.withoutModel}`, `मॉडल नहीं जुड़ा: ${reply.withoutModel}`)}</Notice> : null}
          </>
        ) : (
          <LoadingState />
        )}
      </div>
    </PhonePage>
  );
}
