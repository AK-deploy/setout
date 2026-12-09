import { Suspense, lazy, useEffect, useState } from 'react';
import type { Health } from '../../../shared/api';
import { BRAND } from '../../../shared/brand';
import { DEMO_DEFECTS, applyDefects } from '../../../shared/demo';
import { WORDS, plain } from '../../../shared/words';
import { api } from '../lib/api';
import { useT } from '../lib/i18n';
import { type OwnProject, getDemo, ownProjects } from '../lib/project';
import { Link, paths } from '../lib/router';
import { Button, FootBand, Header, More, Notice, PhonePage, TextButton, WidePage, useFrame } from './kit';
import { SAMPLE_JOB_LINKS, type StartActions, type StartLink, startActions } from './setup/start';
import './setup/shell.css';

// Loaded only when the wide frame needs it, so the phone page and the first paint never wait for three.js.
const SitePicture = lazy(() => import('./setup/SitePicture').then((m) => ({ default: m.SitePicture })));

/**
 * What both frames of the start page say: the job, how, the mode notice, and the links the old top bar and footer held. `health` is undefined until the server has
 * answered (or when it could not): the mode notice then says nothing.
 */
export function StartBody(props: { actions: StartActions; mine: readonly OwnProject[]; health?: Health }) {
  const { actions, mine, health } = props;
  const { t, w } = useT();
  const LINK_WORDS: Record<StartLink, { to: string; text: string }> = {
    drawing: { to: paths.newProject, text: t('Start from a drawing', 'ड्रॉइंग से शुरू करें') },
    checks: { to: paths.checks, text: t('Checks', 'जाँचें') },
    model: { to: paths.model(actions.modelProject), text: t('3D model', '3D मॉडल') },
    settings: { to: paths.settings, text: t('Settings', 'सेटिंग') },
  };
  const SAMPLE_WORDS: Record<(typeof SAMPLE_JOB_LINKS)[number]['key'], string> = {
    sheet: t('QR sheets', 'QR शीट'),
    units: t('Planned units', 'प्लान की यूनिट'),
    records: t('Records', 'रिकॉर्ड'),
  };
  return (
    <>
      <h1 className="sh-job">{t('Check what is built against the drawing, on site.', 'जो बना है उसे ड्रॉइंग से मिलाएँ, साइट पर ही।')}</h1>
      <p className="sh-how">{t('Scan the QR sheet on a column. The drawing appears over the building.', 'कॉलम पर लगी QR शीट स्कैन करें। ड्रॉइंग बिल्डिंग के ऊपर दिखती है।')}</p>
      {health && health.mode !== 'live' ? <Notice className="sh-mode">{w(WORDS.noModelHead)}</Notice> : null}
      <p className="sh-links">
        {actions.links.map((link) => (
          <TextButton key={link} to={LINK_WORDS[link].to}>
            {LINK_WORDS[link].text}
          </TextButton>
        ))}
      </p>
      <p className="sh-links sh-sample">
        <span>{t('Plant building, sample job', 'प्लांट बिल्डिंग, सैंपल जॉब')}</span>
        {SAMPLE_JOB_LINKS.map((link) => (
          <TextButton key={link.key} to={link.to}>
            {SAMPLE_WORDS[link.key]}
          </TextButton>
        ))}
      </p>
      {mine.length > 1 ? (
        <More summary={t('Projects made in this browser', 'इस ब्राउज़र में बने प्रोजेक्ट')}>
          <ul>
            {mine.map((p) => (
              <li key={p.id}>
                <Link to={paths.sheets(p.id)}>{plain(p.name)}</Link>
              </li>
            ))}
          </ul>
        </More>
      ) : null}
    </>
  );
}

/** The start page: on a phone the name with its line, the job, and two buttons on the foot band; from 1024 px the P1 view with the design drawn on it, and the same text beside it. */
export function Home() {
  const { t, w, lang } = useT();
  const frame = useFrame();
  const mine = ownProjects();
  const actions = startActions(mine);
  const [health, setHealth] = useState<Health>();
  useEffect(() => {
    let alive = true;
    api
      .health()
      .then((h) => alive && setHealth(h))
      .catch(() => undefined); // a failure leaves it undefined: the page then says nothing about the mode
    return () => {
      alive = false;
    };
  }, []);

  const site = <Button to={paths.site}>{w(WORDS.tryVirtualSite)}</Button>;
  const main =
    actions.main.kind === 'continue' ? (
      <Button to={paths.sheets(actions.main.project.id)}>{t(`Continue: ${plain(actions.main.project.name)}`, `जारी रखें: ${plain(actions.main.project.name)}`)}</Button>
    ) : (
      site
    );
  const otherButton = (kind: 'alt' | 'paper') =>
    actions.other.kind === 'drawing' ? (
      <Button kind={kind} to={paths.newProject}>
        {t('Start from a drawing', 'ड्रॉइंग से शुरू करें')}
      </Button>
    ) : (
      <Button kind={kind} to={paths.site}>
        {w(WORDS.tryVirtualSite)}
      </Button>
    );

  if (frame === 'wide') {
    const demo = getDemo();
    return (
      <WidePage
        className="sh-start"
        pic={
          <>
            <Suspense fallback={<div className="pic" aria-busy="true" />}>
              <SitePicture
                project={demo}
                built={applyDefects(demo.elements, DEMO_DEFECTS)}
                anchorId="P1"
                design
                alt={t('The sample block with the design drawn over it.', 'सैंपल ब्लॉक, उस पर डिज़ाइन बना है।')}
                unsupported={t('This browser cannot show 3D graphics.', 'यह ब्राउज़र 3D ग्राफ़िक्स नहीं दिखा सकता।')}
              />
            </Suspense>
          </>
        }
        act={
          <>
            {main}
            {otherButton('paper')}
          </>
        }
      >
        <Header project={`${BRAND.name}: ${BRAND.line[lang]}`} />
        <div className="sh-main">
          <StartBody actions={actions} mine={mine} health={health} />
        </div>
      </WidePage>
    );
  }

  return (
    <PhonePage className="sh-start" mainClassName="sh-main" header={<Header project={`${BRAND.name}: ${BRAND.line[lang]}`} />} foot={<FootBand layout="stack" main={main} other={otherButton('alt')} />}>
      <StartBody actions={actions} mine={mine} health={health} />
    </PhonePage>
  );
}
