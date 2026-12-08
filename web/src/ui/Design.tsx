import { useState, type ReactNode } from 'react';
import { LIMITS, WORDS, elementName, needLine, splitLabel, whereText } from '../../../shared/words';
import type { Finding } from '../../../shared/findings';
import { useT } from '../lib/i18n';
import { getDemo } from '../lib/project';
import {
  Answer, Button, CaptionBand, Field, FootBand, Header, ListHead, ListRow, LoadingState, Message, More, NotFoundState, Notice, OfflineState, PhonePage, Plate, QuietLine,
  SaidByModel, SaidByTable, ServerState, StateMessage, Strip, Switch, TextButton, rupees, seconds,
} from './kit';
import { SEVERITY_SENTENCE, secondLookWords, useConfidenceText, useStatusText } from './status-words';
import { SAMPLE_MODEL, SAMPLE_RUN_LINE, sampleFindings } from './setup/sample';
import './setup/parts.css';

/**
 * The parts page (development only: the route exists when `import.meta.env.DEV`). Every kit part once, with its
 * class names as the caption, on sample values. Nothing here talks to the server and nothing here is a check.
 * The drawn parts (pictures, rings, key plan, scale bar, chain, scene) are added in setup-17.
 */

function Part(props: { name: string; children: ReactNode }) {
  return (
    <section className="pt-part">
      <code className="pt-name">{props.name}</code>
      {props.children}
    </section>
  );
}

export function Design() {
  const { t, w, lang } = useT();
  const statusText = useStatusText();
  const confidenceText = useConfidenceText();
  const [which, setWhich] = useState<'site' | 'drawing'>('site');
  const project = getDemo();
  const findings = sampleFindings();
  const f19 = findings.find((f) => f.n === 19) as Finding;
  const place = 'P1 front, left corner';

  const what = (f: Finding) => elementName(f.kind, splitLabel(f.label).what, lang);
  const where = (f: Finding) => whereText(splitLabel(f.label).where, lang);
  const plateOf = (f: Finding) => <Plate n={f.n} cannot={f.status === 'cannot_judge'} plain={f.status === 'not_assessed'} />;
  const rowOf = (f: Finding) => (
    <ListRow
      key={f.n}
      to="#"
      plate={plateOf(f)}
      what={what(f)}
      where={where(f)}
      outcome={statusText(f.status)}
      conf={f.status === 'not_assessed' ? undefined : confidenceText(f.confidence)}
    />
  );
  const draft = `${what(f19)}, ${where(f19)}: ${f19.why}`;

  return (
    <PhonePage title="Shared parts" className="pt-page" mainClassName="pt-main" header={<Header project={project.name} place={place} />}>
      <Notice className="pt-sample">{w(WORDS.sample)}</Notice>

      <Part name=".hdr .hdr-proj .hdr-place .lang">
        <Header project={project.name} place={place} />
      </Part>

      <Part name=".answer .rest">
        <Answer rest={w(WORDS.rest, { n: 70 })}>{needLine(5, 75, lang)}</Answer>
      </Part>

      <Part name=".capband .quiet">
        <CaptionBand lines={[t(...LIMITS.outline(17, 19)), t(...LIMITS.visual)]} />
        <CaptionBand lines={[t(...LIMITS.sim), t(...LIMITS.simExact), t(...LIMITS.visual)]} />
        <CaptionBand lines={[t(...LIMITS.code(1.6))]} />
        <QuietLine className="gut" items={[SAMPLE_MODEL, seconds(SAMPLE_RUN_LINE.seconds * 1000), rupees(SAMPLE_RUN_LINE.inr)]} />
      </Part>

      <Part name=".plate .plate--cannot .plate--plain">
        <p className="gut pt-row">
          <Plate n={51} />
          <Plate n={56} cannot />
          <Plate n={60} plain />
        </p>
      </Part>

      <Part name=".list-head .row .row-what .row-where .row-out .row-conf .row-plan">
        <ListHead left={w(WORDS.worstFirst)} right={w(WORDS.confidence)} />
        <ol>{findings.map(rowOf)}</ol>
      </Part>

      <Part name=".strip">
        <Strip items={[{ n: 51 }, { n: 2 }, { n: 56, cannot: true }, { n: 19 }, { n: 68 }]} current={19} onPick={() => undefined} />
      </Part>

      <Part name=".name .q .outcome .conf">
        <div className="gut">
          <p className="name">{what(f19)}</p>
          <p className="q">{where(f19)}</p>
          <p className="outcome">{statusText(f19.status)}</p>
          <p className="conf">{confidenceText(f19.confidence)}</p>
          <p className="conf">{t(...(secondLookWords(f19) ?? ['', '']))}</p>
        </div>
      </Part>

      <Part name=".switch">
        <div className="gut">
          <Switch
            label={w(WORDS.site)}
            options={[
              { value: 'site', label: w(WORDS.site) },
              { value: 'drawing', label: w(WORDS.drawing) },
            ]}
            value={which}
            onChange={setWhich}
          />
        </div>
      </Part>

      <Part name=".said .said-who">
        <div className="gut">
          <SaidByModel model={SAMPLE_MODEL} lang="en">
            {f19.note}
          </SaidByModel>
          <SaidByTable severity={t(...SEVERITY_SENTENCE.high)} why={f19.why} standard={f19.reference} lang="en" />
        </div>
      </Part>

      <Part name=".btn2 .btn-text">
        <div className="gut pt-row">
          <Button kind="paper">{w(WORDS.draftIssue)}</Button>
          <TextButton onClick={() => undefined}>{w(WORDS.undo)}</TextButton>
        </div>
      </Part>

      <Part name=".msg .msg-to .msg-text .msg--field">
        <div className="gut">
          <Message to={w(WORDS.draftIssue)} lang="en">
            {draft}
          </Message>
          <Message to={w(WORDS.draftIssue)} field>
            <textarea className="pt-draft" rows={4} defaultValue={draft} aria-label={w(WORDS.draftIssue)} />
          </Message>
        </div>
      </Part>

      <Part name=".notice">
        <div className="gut">
          <Notice>{`${w(WORDS.noModelHead)} ${w(WORDS.noModelRest)}`}</Notice>
          <Notice>{t(...LIMITS.sim)}</Notice>
          <Notice>{w(WORDS.offline)}</Notice>
        </div>
      </Part>

      <Part name=".field">
        <div className="gut">
          <Field label={t('Floor to floor height', 'फ़्लोर से फ़्लोर ऊँचाई')}>
            <input defaultValue="3000" inputMode="numeric" />
          </Field>
        </div>
      </Part>

      <Part name=".more">
        <More className="gut" open summary="COL-S2-B3" rows={[['Size', '230 × 450 mm'], ['Concrete', 'M25'], ['Steel', 'Fe 500D']]} />
      </Part>

      <Part name=".state .state-what">
        <StateMessage what={w(WORDS.noChecks)} todo={w(WORDS.noChecksDo)} action={<Button kind="paper" to="/site">{w(WORDS.tryVirtualSite)}</Button>} />
        <OfflineState onRetry={() => undefined} />
        <NotFoundState />
        <ServerState onRetry={() => undefined} />
        <LoadingState />
      </Part>

      <Part name=".foot .btn">
        <FootBand main={<Button to="#">{w(WORDS.startWorst, { n: 51 })}</Button>} />
      </Part>

      <Part name=".foot .foot-ask .foot-two .btn .btn--alt .foot-after">
        <FootBand
          ask={w(WORDS.personAsk)}
          main={<Button>{w(WORDS.confirm)}</Button>}
          other={
            <Button kind="alt" sub={w(WORDS.falseAlarmSub)}>
              {w(WORDS.falseAlarm)}
            </Button>
          }
          after={
            <>
              <span>{w(WORDS.eitherUndone)}</span> <span>{w(WORDS.nothingSent)}</span>
            </>
          }
        />
      </Part>

      <Part name=".wide .wide-pic .wide-side .wide-act (shown at 28%)">
        <div className="pt-mini-wrap">
          <div className="wide pt-mini">
            <div className="wide-pic">
              <div className="pic pt-blank" />
              <CaptionBand lines={[t(...LIMITS.outline(17, 19)), t(...LIMITS.visual)]} />
            </div>
            <div className="wide-side">
              <Header project={project.name} place={place} />
              <Answer rest={w(WORDS.rest, { n: 70 })}>{needLine(5, 75, lang)}</Answer>
              <ListHead left={w(WORDS.worstFirst)} right={w(WORDS.confidence)} />
              <ol>{findings.slice(0, 3).map(rowOf)}</ol>
              <div className="wide-act">
                <Button to="#">{w(WORDS.startWorst, { n: 51 })}</Button>
              </div>
            </div>
          </div>
        </div>
      </Part>
    </PhonePage>
  );
}
