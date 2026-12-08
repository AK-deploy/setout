import { type ReactNode, useEffect, useState } from 'react';
import type { CheckRun } from '../../../../shared/api';
import { reviewList } from '../../../../shared/findings';
import { elementName, splitLabel, whereText } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { navigate } from '../../lib/router';
import { EvidencePicture, ringCaption, scaleOfRun } from '../draw';
import { Button, FootBand, Header, NotFoundState, PhonePage, StatePage, Strip, TextButton } from '../kit';
import { decidedWords } from '../result';
import { useStatusText } from '../status-words';
import { BasisConfidence } from '../unit/repair';
import { sendingLinks } from './links';
import { markSent, sentRecord } from './sent';
import { clock } from './when';

/**
 * What this browser knows about the message of one finding: when it was confirmed, when WhatsApp was opened with the
 * message, and the person's own note that it was sent. Nothing without a record that WhatsApp was opened.
 */
export function SentLines(props: { run: CheckRun; n: number }) {
  const { run, n } = props;
  const { t } = useT();
  const [record, setRecord] = useState(() => sentRecord(run.id, n));
  if (record === undefined) return null;
  const decision = run.findings.find((f) => f.n === n)?.decision;
  const opened = clock(record.openedAt, 'en');
  return (
    <div className="sd-state">
      {decision?.verdict === 'confirmed' ? <p>{decidedWords(decision, t)}</p> : null}
      <p>{t(`WhatsApp opened with the message ${opened}.`, `${opened} पर WhatsApp मैसेज के साथ खुला।`)}</p>
      {record.markedAt !== undefined ? (
        <p>{t('Marked as sent by you.', 'आपने इसे भेजा हुआ मार्क किया।')}</p>
      ) : (
        <TextButton onClick={() => setRecord(markSent(run.id, n, new Date()) ?? record)}>{t('Mark as sent', 'भेजा हुआ मार्क करें')}</TextButton>
      )}
    </div>
  );
}

/**
 * The finding after "Send on WhatsApp" was pressed. The page never says the message was sent: it says what the product
 * knows, and the person marks it. `head` replaces the finding's own four lines when the screen that owns the open
 * finding passes its own.
 */
export function SentPage(props: { run: CheckRun; n: number; place?: string; head?: ReactNode; findingHref?: (n: number) => string; reportHref?: string }) {
  const { run, n, place, head } = props;
  const findingHref = props.findingHref ?? ((k: number) => sendingLinks.finding(run.id, k));
  const reportHref = props.reportHref ?? sendingLinks.report(run.projectId);
  const { t, lang } = useT();
  const statusText = useStatusText();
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
  const caption = ringCaption(run.source, scaleOfRun(run), t);

  const foot = (
    <FootBand
      main={next ? <Button to={findingHref(next.n)}>{t(`Next: ${next.n}`, `अगला: ${next.n}`)}</Button> : <Button to={reportHref}>{t('Day report', 'दिन की रिपोर्ट')}</Button>}
    />
  );

  return (
    <PhonePage className="sd-sent" title={t('Issue for the crew', 'क्रू के लिए इश्यू')} header={<Header project={run.projectName} place={place} />} foot={foot}>
      <Strip items={need.map((f) => ({ n: f.n, cannot: f.status === 'cannot_judge' }))} current={n} to={findingHref} />
      <div className="gut">
        {head ?? (
          <>
            <h1 className="name">{name}</h1>
            <p className="q">{whereText(where, lang)}</p>
            <p className="outcome">{statusText(finding.status)}</p>
            <BasisConfidence finding={finding} />
          </>
        )}
        <EvidencePicture run={run} n={n} which="site" what={name} />
        {caption ? <p className="q">{caption}</p> : null}
        <SentLines key={n} run={run} n={n} />
      </div>
    </PhonePage>
  );
}
