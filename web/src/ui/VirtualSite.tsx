import { useMemo, useRef, useState } from 'react';
import type { CheckRun } from '../../../shared/api';
import { BRAND } from '../../../shared/brand';
import { DEMO_DEFECTS } from '../../../shared/demo';
import type { Anchor } from '../../../shared/types';
import type { Capture } from '../check/capture';
import { SCOPES, type Scope } from '../../../shared/check/marks';
import { type Stage, sendCheck } from '../check/run';
import { type Score, scoreCheck } from '../check/score';
import { ApiFailure } from '../lib/api';
import { useT } from '../lib/i18n';
import { getDemo } from '../lib/project';
import { Link } from '../lib/router';
import { CheckOptions, Progress } from './CheckControls';
import { Findings } from './Findings';
import { RunPictures } from './RunPictures';
import { ReportDialog } from './ReportDialog';
import { RunRecord, StatStrip, SummaryBlock } from './RunSummary';
import { ActionBar } from './ActionBar';
import { Figure, Provenance } from './Provenance';
import { Disclosure, Section } from './Surface';
import { SegmentedControl } from './SegmentedControl';
import { MarkerDisc } from './Marker';
import { Notice } from './bits';
import { SiteView, type SiteViewHandle } from './capture/SiteView';
import { SimulatedPlate, SimulatedRow, StampBox, StandInResultRow } from './Stamp';

/** The simulated as-built site: stand on a spot, look round, and run a real check against the drawings. */
export function VirtualSite() {
  const { t } = useT();
  const project = getDemo();
  const spots = useMemo(() => project.anchors.filter((a) => a.kind === 'upright'), [project]);
  const site = useRef<SiteViewHandle>(null);
  const [spot, setSpot] = useState(spots[0]?.id ?? 'P1');
  const [scope, setScope] = useState<Scope>(SCOPES[0] as Scope);
  const [storey, setStorey] = useState<number | 'all'>('all');
  const [stage, setStage] = useState<Stage>();
  const [marksCount, setMarksCount] = useState(0);
  const [leftOut, setLeftOut] = useState(0);
  const [hidden, setHidden] = useState(0);
  const [run, setRun] = useState<CheckRun>();
  const [score, setScore] = useState<Score>();
  const [error, setError] = useState<string>();
  const [active, setActive] = useState<number>();
  const [report, setReport] = useState(false);
  const [unsupported, setUnsupported] = useState(false);
  const [dragged, setDragged] = useState(false);
  const captured = useRef<Capture>(undefined);

  const check = async () => {
    if (stage) return;
    setError(undefined);
    setRun(undefined);
    setScore(undefined);
    setActive(undefined);
    try {
      const cap = site.current?.capture(scope, storey);
      if (!cap) return;
      if (cap.marks.length === 0) {
        setError(t('Nothing in this scope is in view from here. Turn towards the building, or choose another scope or floor.', 'इस दायरे का कुछ भी यहाँ से नहीं दिख रहा। इमारत की ओर घूमें, या दूसरा दायरा या मंज़िल चुनें।'));
        return;
      }
      captured.current = cap;
      setMarksCount(cap.marks.length);
      setLeftOut(cap.leftOut);
      setHidden(cap.hidden);
      const result = await sendCheck(cap, { projectId: project.id, anchorId: spot, source: 'virtual' }, undefined, setStage);
      setRun(result);
      setScore(scoreCheck(result.findings, DEMO_DEFECTS, new Set(cap.inView)));
    } catch (e) {
      setError(e instanceof ApiFailure ? e.message : e instanceof Error ? e.message : t('The check failed.', 'जाँच विफल रही।'));
    } finally {
      setStage(undefined);
    }
  };

  const busy = stage !== undefined;

  /** Save what the camera sees as a JPEG, for checking through the photo route or an agent. */
  const savePhoto = async () => {
    if (!site.current) return;
    const blob = await site.current.photo();
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `${BRAND.slug}-${project.id}-${spot}.jpg`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  };

  // "P1 · front, left corner" is the id, then the name: the id in mono on the cell, the name under it.
  const spotParts = (a: Anchor): [string, string] => {
    const [id = a.id, ...rest] = a.label.split(' · ');
    // A long word may break at a soft hyphen on a 360 px phone, where a quarter of the width is 80 px.
    return [id, rest.join(' · ').replace(/\b(\w{5,})ing\b/g, '$1\u00ADing')];
  };
  const spotIndex = Math.max(0, spots.findIndex((a) => a.id === spot));
  const current = spots[spotIndex];
  const chooseSpot = (id: string) => {
    if (busy) return;
    setSpot(id);
    setRun(undefined);
    setScore(undefined);
  };
  // Arrow keys on the spot selector step to the next or previous spot.
  const stepSpot = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const next = spots[spotIndex + (e.key === 'ArrowRight' ? 1 : -1)];
    if (!next) return;
    e.preventDefault();
    chooseSpot(next.id);
    requestAnimationFrame(() => (e.currentTarget as HTMLElement).querySelectorAll('button')[spots.indexOf(next)]?.focus());
  };

  const checkLabel = busy ? t('Checking…', 'जाँच हो रही है…') : run ? t('Check again', 'फिर से जाँचें') : t('Check as-built', 'निर्माण की जाँच करें');

  return (
    <main className="page vsite">
      <header className="vsite-head">
        <h1>{t('Virtual site', 'नक़ली साइट')}</h1>
        <p>{t('This is the block as it was put up, with defects planted on purpose. Stand on a spot, look around, and check it against the drawings.', 'यह ब्लॉक वैसा है जैसा बनाया गया, जिसमें जान-बूझकर कुछ गलतियाँ रखी गई हैं। किसी जगह खड़े हों, चारों ओर देखें और ड्रॉइंग से मिलान करें।')}</p>
        <Provenance label={t('Project', 'प्रोजेक्ट')} value={`${project.name}, ${project.place}`} />
        <Disclosure title={t('How a check works', 'जाँच कैसे होती है')} defaultOpen={false}>
          <p>
            {t(
              'A check takes your view and the drawing from the same spot, and judges every element of the drawing on its own close-up: the site, the design, and the site with that element outlined. The site is drawn by code; nothing here is a photo of a real place. A saved view has a QR sheet in it, so it can also be checked on its own through the photo route or by an agent.',
              'जाँच में आपका दृश्य और उसी जगह से ड्रॉइंग ली जाती है, और ड्रॉइंग का हर हिस्सा अपनी क़रीबी तस्वीर पर परखा जाता है: साइट, डिज़ाइन, और उस हिस्से की रूपरेखा वाली साइट। यह साइट कोड से बनी है; यहाँ कुछ भी किसी असली जगह की फ़ोटो नहीं है। सहेजे गए दृश्य में QR शीट होती है, इसलिए उसे फ़ोटो रूट या किसी एजेंट से अलग से भी जाँचा जा सकता है।',
            )}
          </p>
        </Disclosure>
      </header>

      <StampBox className="vsite-stamp">
        <SimulatedRow />
        {run?.mode === 'standin' && <StandInResultRow />}
      </StampBox>

      <div className="vsite-grid">
        <section className="vsite-stage" aria-label={t('The simulated site', 'नक़ली साइट')}>
          <div className="vsite-spots" onKeyDown={stepSpot}>
            <div className="vsite-spots-head">
              <span className="vsite-spots-label">{t('Where to stand', 'कहाँ खड़े हों')}</span>
              <span className="vsite-counter mono" aria-label={t(`Spot ${spotIndex + 1} of ${spots.length}`, `${spots.length} में से जगह ${spotIndex + 1}`)}>
                {spotIndex + 1} / {spots.length}
              </span>
            </div>
            <SegmentedControl
              className="spot-seg"
              label={t('Where to stand', 'कहाँ खड़े हों')}
              value={spot}
              onChange={chooseSpot}
              options={spots.map((a) => {
                const [id, name] = spotParts(a);
                return { value: a.id, label: <span className="spot-id">{id}</span>, note: name };
              })}
            />
          </div>
          <div hidden={run !== undefined}>
            <Figure
              n={1}
              notToScale
              caption={`${current ? spotParts(current)[1] : ''}. ${t('Simulated view of the block from this spot, drawn by code. Not a photo.', 'इस जगह से ब्लॉक का नक़ली दृश्य, कोड से बना। फ़ोटो नहीं।')}`}
            >
              <div className="vsite-canvas">
                <SiteView
                  ref={site}
                  project={project}
                  spot={spot}
                  className="vsite-view"
                  label={t('Simulated site. Drag, or use the arrow keys, to look around.', 'नक़ली साइट। देखने के लिए खींचें या तीर कुंजियाँ दबाएँ।')}
                  onTurn={() => setDragged(true)}
                  onUnsupported={() => setUnsupported(true)}
                />
                <SimulatedPlate />
                {!dragged && <span className="vsite-hint">{t('Drag to look around', 'देखने के लिए खींचें')}</span>}
              </div>
            </Figure>
          </div>
          {unsupported && <Notice tone="error">{t('This browser cannot show 3D graphics, so the virtual site cannot run here.', 'यह ब्राउज़र 3D नहीं दिखा सकता, इसलिए नक़ली साइट यहाँ नहीं चलेगी।')}</Notice>}
          {run && (
            <>
              <RunPictures run={run} active={active} onActive={setActive} />
              <button
                type="button"
                className="btn ghost"
                onClick={() => {
                  setRun(undefined);
                  setScore(undefined);
                }}
              >
                {t('Back to the site, to look around', 'साइट पर वापस, चारों ओर देखने के लिए')}
              </button>
            </>
          )}
        </section>

        <section className="vsite-panel" aria-label={t('Check', 'जाँच')}>
          <CheckOptions project={project} scope={scope} storey={storey} onScope={setScope} onStorey={setStorey} disabled={busy} />
          <ActionBar
            label={checkLabel}
            onClick={check}
            disabled={busy || unsupported}
            reason={busy ? t('A check is running. One measured check took 96 s.', 'जाँच चल रही है। एक नापी गई जाँच में 96 सेकंड लगे।') : unsupported ? t('This browser cannot show 3D graphics.', 'यह ब्राउज़र 3D नहीं दिखा सकता।') : undefined}
          />
          {stage && stage !== 'done' && <Progress stage={stage} marks={marksCount} />}
          {error && <Notice tone="error">{error}</Notice>}
          {!run && !busy && !unsupported && (
            <button type="button" className="btn ghost" onClick={savePhoto}>
              {t('Save this view as a photo', 'इस दृश्य को फ़ोटो के रूप में सहेजें')}
            </button>
          )}

          {run && score && (
            <>
              <div className="run-summary">
                <SummaryBlock run={run} onJump={setActive} links={false} />
                <StatStrip run={run} />
              </div>
              {run.mode === 'live' ? (
                <Section title={t('Against what was planted', 'रखी गई गलतियों के मुक़ाबले')} className="scorecard">
                  <ul className="score-rows">
                    <li>
                      <strong>{score.caught.length}</strong>
                      <span>
                        {t('planted defects caught', 'गलतियाँ पकड़ी गईं')}
                        {score.caught.length > 0 && <span className="fine block">{t('Numbers', 'संख्याएँ')}: {score.caught.map((c) => c.finding.n).join(', ')}</span>}
                      </span>
                    </li>
                    <li>
                      <strong>{score.missed.length}</strong>
                      <span>
                        {t('missed (passed as matching)', 'छूट गईं (सही मान ली गईं)')}
                        {score.missed.map((m) => (
                          <span className="score-miss" key={m.defect.id}>
                            <MarkerDisc n={m.finding.n} /> <span>{m.defect.story}</span>
                          </span>
                        ))}
                      </span>
                    </li>
                    <li>
                      <strong>{score.unsure.length}</strong>
                      <span>{t('planted defects it would not judge', 'गलतियाँ जिन पर मॉडल ने राय नहीं दी')}</span>
                    </li>
                    <li>
                      <strong>{score.falseAlarms.length}</strong>
                      <span>
                        {t('false alarms', 'ग़लत चेतावनियाँ')}
                        {score.falseAlarms.length > 0 && <span className="fine block">{t('Numbers', 'संख्याएँ')}: {score.falseAlarms.map((f) => f.n).join(', ')}</span>}
                      </span>
                    </li>
                  </ul>
                  {score.notMarked.length > 0 && (
                    <p className="fine">
                      {t(
                        `${score.notMarked.length} more planted defect${score.notMarked.length === 1 ? ' is' : 's are'} in view but outside what this check covered. Choose “Everything in view”, or the scope and floor ${score.notMarked.length === 1 ? 'it is' : 'they are'} in.`,
                        `${score.notMarked.length} और गलतियाँ दिख रही हैं पर इस जाँच के दायरे से बाहर हैं। “दिख रहा सब कुछ” चुनें, या वह दायरा और मंज़िल जिसमें वे हैं।`,
                      )}
                    </p>
                  )}
                </Section>
              ) : (
                <Notice>{t('With a model connected, this check is scored here against the defects planted in view: caught, missed and false alarms.', 'मॉडल जुड़ा होने पर यह जाँच यहाँ रखी गई गलतियों के मुक़ाबले आँकी जाती है: पकड़ी गईं, छूट गईं और ग़लत चेतावनियाँ।')}</Notice>
              )}
              {hidden > 0 && (
                <p className="fine">
                  {t(
                    `${hidden} elements are in view but mostly hidden behind others from this spot, so they were not judged. Check them from a spot that shows them.`,
                    `${hidden} हिस्से दिख तो रहे हैं पर इस जगह से ज़्यादातर दूसरे हिस्सों के पीछे छिपे हैं, इसलिए उन्हें नहीं परखा गया। उन्हें ऐसी जगह से जाँचें जहाँ से वे दिखें।`,
                  )}
                </p>
              )}
              {leftOut > 0 && <p className="fine">{t(`${leftOut} small or distant elements in view did not fit in this check. Move closer or narrow the scope to cover them.`, `दृश्य के ${leftOut} छोटे या दूर के हिस्से इस जाँच में नहीं आ सके। उन्हें शामिल करने के लिए पास जाएँ या दायरा छोटा करें।`)}</p>}
              <Section title={t('Findings to review', 'समीक्षा के लिए नतीजे')}>
                <Findings run={run} onRun={setRun} active={active} onActive={setActive} onlyOpen />
              </Section>
              <div className="vsite-links">
                <Link className="btn ghost" to={`/checks/${run.id}`}>
                  {t('Open in Checks', '“जाँचें” में खोलें')}
                </Link>
                <button type="button" className="btn ghost" onClick={() => setReport(true)}>
                  {t('Write today’s site report', 'आज की साइट रिपोर्ट लिखें')}
                </button>
                <Link className="btn ghost" to={`/model/${project.id}`}>
                  {t('See findings on the model', 'मॉडल पर नतीजे देखें')}
                </Link>
              </div>
              <RunRecord run={run} />
            </>
          )}
        </section>
      </div>
      {report && <ReportDialog projectId={project.id} onClose={() => setReport(false)} />}
    </main>
  );
}
