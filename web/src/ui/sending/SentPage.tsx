import { type ReactNode, useEffect, useState } from 'react';
import type { CheckRun } from '../../../../shared/api';
import { reviewList } from '../../../../shared/findings';
import { jobWords } from '../start/jobs';
import { elementName, splitLabel, whereText } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { useProject } from '../../lib/project';
import { navigate } from '../../lib/router';
import { EvidencePair } from '../draw/EvidencePair';
import { Key, NotFoundState, Notice, Plate, Row, Rows, Sheet, StatePage, TitleBlock } from '../kit';
import { whenShort } from '../result/format';
import { sendingLinks } from './links';
import { markSent, sentRecord } from './sent';
import { clock } from './when';
import './sheet.css';

/**
 * What this browser knows about the message of one finding: when it was confirmed, when WhatsApp was opened with the
 * message, and the person's own note that it was sent. Nothing without a record that WhatsApp was opened.
 */
export function SentLines(props: { run: CheckRun; n: number }) {
  const { run, n } = props;
  const { t, lang } = useT();
  const [record, setRecord] = useState(() => sentRecord(run.id, n));
  if (record === undefined) return null;
  const decision = run.findings.find((f) => f.n === n)?.decision;
  return (
    <Rows className="sd-rows">
      {decision?.verdict === 'confirmed' ? <Row label={t('Confirmed', 'पुष्टि हुई')} value={whenShort(decision.at, lang)} /> : null}
      <Row label={t('WhatsApp opened', 'WhatsApp खुला')} value={clock(record.openedAt, lang)} />
      {record.markedAt !== undefined ? (
        <Row label={t('Marked as sent', 'भेजा हुआ मार्क किया')} value={clock(record.markedAt, lang)} />
      ) : (
        <Row end={<Key size="tool" onClick={() => setRecord(markSent(run.id, n, new Date()) ?? record)}>{t('Mark as sent', 'भेजा हुआ मार्क करें')}</Key>} />
      )}
    </Rows>
  );
}

/**
 * The finding after "Send on WhatsApp" was pressed. The page never says the message was sent: it says what the product
 * knows, and the person marks it. `head` replaces the finding's own plate and name when the screen that owns the open
 * finding passes its own.
 */
export function SentPage(props: { run: CheckRun; n: number; place?: string; head?: ReactNode; findingHref?: (n: number) => string; reportHref?: string }) {
  const { run, n, place, head } = props;
  const findingHref = props.findingHref ?? ((k: number) => sendingLinks.finding(run.id, k));
  const reportHref = props.reportHref ?? sendingLinks.report(run.projectId);
  const { t, lang } = useT();
  const loaded = useProject(run.projectId);
  const finding = run.findings.find((f) => f.n === n);
  const known = finding !== undefined && sentRecord(run.id, n) !== undefined;

  // The address was opened on another phone, or storage was cleared: the page states nothing it does not know.
  useEffect(() => {
    if (finding !== undefined && !known) navigate(findingHref(n), true);
  }, [finding !== undefined, known, run.id, n]);

  if (!finding) {
    return (
      <StatePage project={run.projectName} place={place}>
        <NotFoundState />
      </StatePage>
    );
  }
  if (!known) return null;

  const need = reviewList(run.findings);
  const i = need.findIndex((f) => f.n === n);
  const next = i >= 0 ? need[i + 1] : undefined;
  const { what, where } = splitLabel(finding.label);
  const name = elementName(finding.kind, what, lang);
  const title = t('Issue for the crew', 'क्रू के लिए इश्यू');

  return (
    <Sheet
      className="sd"
      title={title}
      h1={title}
      head={
        head ?? (
          <>
            <Plate n={finding.n} kind={finding.status === 'cannot_judge' ? 'cj' : 'nb'} size="l" />
            <p className="sd-name">
              <span className="t-title">{name}</span>
              <span className="t-min">{whereText(where, lang)}</span>
            </p>
          </>
        )
      }
      field={
        <>
          {loaded.state === 'ready' ? (
            <EvidencePair run={run} n={n} what={name} project={loaded.project} />
          ) : loaded.state === 'error' ? (
            <Notice alert>
              <span lang="en">{loaded.message}</span>
            </Notice>
          ) : null}
          <SentLines key={n} run={run} n={n} />
        </>
      }
      foot={
        <TitleBlock back={findingHref(n)} title={title} sub={jobWords({ id: run.projectId, name: run.projectName, place: '' }, lang).name} mark={run.anchorId}>
          {next ? (
            <Key kind="ink" to={findingHref(next.n)} after={<Plate n={next.n} kind={next.status === 'cannot_judge' ? 'cj' : 'nb'} />}>
              {t('Next', 'अगला')}
            </Key>
          ) : (
            <Key kind="ink" pictogram="record" to={reportHref}>
              {t('Day report', 'दिन की रिपोर्ट')}
            </Key>
          )}
        </TitleBlock>
      }
    />
  );
}
