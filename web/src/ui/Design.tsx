import { Suspense, lazy, useEffect, useState, type ReactNode } from 'react';
import type { CheckRun } from '../../../shared/api';
import { DEMO_DEFECTS, applyDefects } from '../../../shared/demo';
import { LIMITS, WORDS, elementName, needLine, splitLabel, whereText } from '../../../shared/words';
import { type Finding, reviewList } from '../../../shared/findings';
import { ApiFailure, api } from '../lib/api';
import { useT } from '../lib/i18n';
import { getDemo } from '../lib/project';
import { recall } from '../lib/session';
import { scoreCheck } from '../check/score';
import {
  Answer, Button, CaptionBand, FailureState, Field, FootBand, Header, ListHead, ListRow, LoadingState, Message, More, NotFoundState, Notice, OfflineState, PhonePage, Plate, QuietLine,
  SaidByModel, SaidByTable, ServerState, StateMessage, Strip, Switch, TextButton, rupees, seconds,
} from './kit';
import {
  DimensionChain, EvidencePicture, KeyPlan, LineSwatch, PictureCaption, RingThumb, RunPicture, ScaleBar, SiteDrawingSwitch, limitLines, planGrid, planMarkOf, scaleOfRun,
} from './draw';
import { LiveBand } from './capture/LiveBand';
import { ProblemBody, ProblemFoot } from './capture/ProblemBody';
import { ScopeFields } from './capture/Scope';
import { WaitBand, waitWhat } from './capture/WaitBand';
import { scopeLine } from './capture/words';
import { ScorePhone, ScoreTable, findingNames, picAlt, sheetName } from './result';
import { BasisConfidence, SecondLookCell, secondLookCell } from './unit/repair';
import { SCOPES } from '../../../shared/check/marks';
import { SEVERITY_SENTENCE, useStatusText } from './status-words';
import { SAMPLE_MODEL, SAMPLE_RUN_LINE, sampleFindings } from './setup/sample';
import './setup/parts.css';

// Loaded only when this section is on the page, so the page and the first paint never wait for three.
const SitePicture = lazy(() => import('./setup/SitePicture').then((m) => ({ default: m.SitePicture })));

/**
 * The parts page (development only: the route exists when `import.meta.env.DEV`). Every kit part once, with its
 * class names as the caption, on sample values. Nothing here talks to the server and nothing here is a check.
 * The drawn parts come from draw and are shown once each; the picture of a check is the last check this browser made,
 * read as the viewer reads it, and with none there is a message and no picture. The plant-room scene is not here: no
 * data for it is defined.
 */

const noop = () => undefined;

function Part(props: { name: string; children: ReactNode }) {
  return (
    <section className="pt-part">
      <code className="pt-name">{props.name}</code>
      {props.children}
    </section>
  );
}

type Last = { state: 'loading' } | { state: 'none' } | { state: 'ready'; run: CheckRun } | { state: 'failed'; failure: unknown };

/**
 * The picture parts of a real check, from the last check this browser made, read as the viewer reads it. With none, the
 * message that there is none; a check that cannot be loaded is shown as the failure. No picture, mark or finding is made here.
 */
function CheckPictures() {
  const { t, w, lang } = useT();
  const statusText = useStatusText();
  const [which, setWhich] = useState<'site' | 'drawing'>('site');
  const [last, setLast] = useState<Last>(() => (recall<{ id: string }>('lastRun') ? { state: 'loading' } : { state: 'none' }));
  // A failure that is not the server's answer is thrown again, from render, so the error boundary shows it.
  const [crash, setCrash] = useState<unknown>();
  if (crash !== undefined) throw crash;

  useEffect(() => {
    const stored = recall<{ id: string }>('lastRun');
    if (!stored) return;
    let alive = true;
    api
      .run(stored.id)
      .then((run) => alive && setLast({ state: 'ready', run }))
      .catch((e: unknown) => {
        if (!alive) return;
        if (e instanceof ApiFailure) setLast({ state: 'failed', failure: e });
        else setCrash(e);
      });
    return () => {
      alive = false;
    };
  }, []);

  if (last.state === 'loading') return <LoadingState />;
  if (last.state === 'failed') return <FailureState failure={last.failure} onRetry={() => location.reload()} />;
  if (last.state === 'none')
    return <StateMessage what={w(WORDS.noChecks)} todo={w(WORDS.noChecksDo)} action={<Button kind="paper" to="/site">{w(WORDS.tryVirtualSite)}</Button>} />;

  const run = last.run;
  const need = reviewList(run.findings).map((f) => f.n);
  const first = need[0] === undefined ? undefined : run.findings.find((f) => f.n === need[0]);
  const sheet = sheetName(undefined, run.anchorId, lang);
  const alt = picAlt(sheet, need.length, t);
  const lines = limitLines({ source: run.source, scale: scaleOfRun(run), codeDistanceM: run.view?.codeDistanceM, checked: run.mode === 'live' }, t);
  return (
    <>
      <RunPicture
        run={run}
        need={need}
        labelFor={(f) => `${f.n}, ${findingNames(f, lang).what}, ${statusText(f.status)}`}
        alt={alt}
        maxH={204}
        phone
        design="toggle"
        scaleBar
      />
      <PictureCaption lines={lines} />
      <p className="gut pt-row">
        <RingThumb run={run} need={need} width={96} alt={alt} />
      </p>
      {first ? (
        <>
          <EvidencePicture run={run} n={first.n} which={which} what={findingNames(first, lang).what} />
          <div className="gut">
            <SiteDrawingSwitch which={which} onChange={setWhich} />
          </div>
        </>
      ) : null}
    </>
  );
}

export function Design() {
  const { t, w, lang } = useT();
  const statusText = useStatusText();
  const [which, setWhich] = useState<'site' | 'drawing'>('site');
  const [startedAt] = useState(() => Date.now());
  const project = getDemo();
  const findings = sampleFindings();
  const f19 = findings.find((f) => f.n === 19) as Finding;
  const place = 'P1 front, left corner';

  const what = (f: Finding) => elementName(f.kind, splitLabel(f.label).what, lang);
  const where = (f: Finding) => whereText(splitLabel(f.label).where, lang);
  const plateOf = (f: Finding) => <Plate n={f.n} cannot={f.status === 'cannot_judge'} plain={f.status === 'not_assessed'} />;
  const elementOf = (id: string) => {
    const el = project.elements.find((e) => e.id === id);
    if (!el) throw new Error(`The sample element ${id} is not in the built-in project.`);
    return el;
  };
  const rowOf = (f: Finding) => {
    const el = elementOf(f.elementId);
    return (
      <ListRow
        key={f.n}
        to="#"
        plate={plateOf(f)}
        what={what(f)}
        where={where(f)}
        outcome={statusText(f.status)}
        conf={secondLookCell(f) ? <SecondLookCell finding={f} /> : undefined}
        plan={<KeyPlan {...planGrid(project)} mark={planMarkOf(el)} grid={el.grid} size={44} plain={f.status === 'not_assessed'} />}
      />
    );
  };
  const col = elementOf('COL-S2-B3');
  const score = scoreCheck(findings, DEMO_DEFECTS, new Set(findings.map((f) => f.elementId)));
  const auto = SCOPES.find((s) => s.id === 'auto');
  if (!auto) throw new Error('The scope "auto" is not in SCOPES.');
  const scopeText = scopeLine(auto, 'all', lang, t);
  const refused = { kind: 'refused', code: 'no_code', message: 'No sheet code was found in the photo.' } as const;
  const liveBase = { sheetId: 'P1', scopeText, options: false, onOptions: noop, pickers: null, onCheck: noop, onStop: noop };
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
        <CaptionBand lines={[t(...LIMITS.sim), t(...LIMITS.simExact(17, 19)), t(...LIMITS.visual)]} />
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

      <Part name=".swatch .swatch--ring">
        <p className="gut pt-row">
          <span>
            <LineSwatch kind="design" />
            <span className="q">{w(WORDS.drawing)}</span>
          </span>
          <span>
            <LineSwatch kind="ring" />
            <span className="q">{w(WORDS.ringCaption, { cm: 17 })}</span>
          </span>
        </p>
      </Part>

      <Part name=".scalebar .scalebar--flow">
        <div className="gut">
          <ScaleBar flow scale={{ focalPx: 1248, atM: 19.2, errorCm: 16.9 }} pictureWidth={1600} imgW={360} frameW={360} />
        </div>
      </Part>

      <Part name=".keyplan .keyplan--small .kp-mark">
        <div className="pt-plans">
          <KeyPlan {...planGrid(project)} mark={planMarkOf(col)} grid={col.grid} size={150} />
          <KeyPlan {...planGrid(project)} mark={planMarkOf(col)} grid={col.grid} size={44} />
        </div>
      </Part>

      <Part name=".chain (closed, then open with the gap in red pen)">
        <div className="gut">
          <DimensionChain bays={[3600, 4200, 3600]} overall={11400} />
          <DimensionChain bays={[3600, 4200]} overall={11400} sameWithin={22.8} />
        </div>
      </Part>

      <Part name=".pic with the design as lines (the virtual site from P1)">
        <div className="pt-pic">
          <Suspense fallback={<div className="pic" aria-busy="true" />}>
            <SitePicture
              project={project}
              built={applyDefects(project.elements, DEMO_DEFECTS)}
              anchorId="P1"
              design
              alt={t('The sample block with the design drawn over it.', 'सैंपल ब्लॉक, उस पर डिज़ाइन बना है।')}
              unsupported={t('This browser cannot show 3D graphics.', 'यह ब्राउज़र 3D ग्राफ़िक्स नहीं दिखा सकता।')}
            />
          </Suspense>
        </div>
        <PictureCaption lines={[t(...LIMITS.sim), t(...LIMITS.simExact(17, 19)), t(...LIMITS.visual)]} />
      </Part>

      <Part name=".pic .pic-toggle .pu-plate .scalebar .draw-thumb .draw-evidence (the last check of this browser)">
        <CheckPictures />
      </Part>

      <Part name=".list-head .row .row-what .row-where .row-out .row-conf .row-plan">
        <ListHead left={w(WORDS.worstFirst)} right={w(WORDS.secondLook)} />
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
          <BasisConfidence finding={f19} />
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

      <Part name=".cap-band .cap-top .cap-word .cap-sub .cap-scope (the live band, four states)">
        <LiveBand {...liveBase} lock="searching" />
        <LiveBand {...liveBase} lock="locked" distanceM={1.6} />
        <LiveBand {...liveBase} lock="held" holdLeftS={4} />
        <LiveBand {...liveBase} lock="lost" wrongCode />
      </Part>

      <Part name=".cap-band .cap-pickers (the live band with the two pickers open)">
        <LiveBand
          {...liveBase}
          lock="locked"
          distanceM={1.6}
          options
          pickers={<ScopeFields project={project} scope={auto} storey="all" onScope={noop} onStorey={noop} />}
        />
      </Part>

      <Part name=".cap-band .cap-wait .cap-time .cap-prog (the wait)">
        <WaitBand what={waitWhat(5, t)} startedAt={startedAt} onStop={noop} />
      </Part>

      <Part name=".cap-page .answer .run + .foot (a refused photo)">
        <ProblemBody problem={refused} at="photo" />
        <ProblemFoot problem={refused} at="photo" onMain={noop} onExample={noop} />
      </Part>

      <Part name=".rg-score .more (the scorecard, phone)">
        <ScorePhone score={score} hrefFor={() => '#'} />
      </Part>

      <Part name=".wx-score .tbl (the scorecard, wide)">
        <div className="gut">
          <ScoreTable score={score} />
        </div>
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
              <ListHead left={w(WORDS.worstFirst)} right={w(WORDS.secondLook)} />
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
