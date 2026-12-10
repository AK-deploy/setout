import { useState } from 'react';
import { DEMO_PROJECT_ID } from '../../../shared/demo';
import { anchorLink } from '../../../shared/qr/link';
import { WORDS } from '../../../shared/words';
import { useT } from '../lib/i18n';
import { getDemo, heldJobs } from '../lib/project';
import { Link, paths } from '../lib/router';
import { FloorSheetDrawing } from './draw/FloorSheetDrawing';
import { KeyPlan } from './draw/KeyPlanView';
import { planGrid, planMarkOf } from './draw/run';
import { Key, Sheet, TitleBlock } from './kit';
// hero.ts and Hero.tsx differ only in case: on a case-insensitive disk './start/Hero' would name hero.ts, so the extension is written out.
// @ts-expect-error TS5097: an import path may not end with .tsx (it names the file exactly)
import { Hero } from './start/Hero.tsx';
import { JobBlock, JobGo, Places } from './start/JobBlock';
import { jobFacts, plantProject } from './start/jobs';
import { Returning } from './start/Returning';
import { Wordmark } from './start/Wordmark';
import './start/start.css';

/** The start page. A phone that holds jobs gets the returning page; any other the first visit. The list is read again when the returning page says it changed. */
export function Home() {
  const [jobs, setJobs] = useState(() => heldJobs());
  return jobs.length > 0 ? <Returning jobs={jobs} onChange={() => setJobs(heldJobs())} /> : <FirstVisit />;
}

/** The ringed column of the start picture on the key plan of the built-in block, for the laptop strip. Decoration: the picture's name says it. */
function RingedOnPlan() {
  const demo = getDemo();
  const column = demo.elements.find((e) => e.id === 'COL-S2-B3');
  const p1 = demo.anchors.find((a) => a.id === 'P1');
  if (!column || !p1?.stand) return null;
  const dx = p1.stand.target[0] - p1.stand.eye[0];
  const dz = p1.stand.target[2] - p1.stand.eye[2];
  const d = Math.hypot(dx, dz) || 1;
  return (
    <div className="s1-kp">
      <KeyPlan {...planGrid(demo)} mark={planMarkOf(column)} grid="B3" size={300} plate={19} viewpoint={{ at: [p1.stand.eye[0], p1.stand.eye[2]], towards: [dx / d, dz / d], label: 'P1' }} decorative />
    </div>
  );
}

function FirstVisit() {
  const { t, w, lang } = useT();
  const [ready, setReady] = useState(false);
  const plant = plantProject();
  const f = jobFacts(plant, lang);
  const origin = typeof location === 'undefined' ? '' : location.origin;
  return (
    <Sheet
      className="s1"
      ready={ready}
      field={
        <Link className="pic hero-box" to={paths.site} aria-label={t('19, Virtual site', '19, वर्चुअल साइट')}>
          <Hero onReady={() => setReady(true)} />
        </Link>
      }
      panel={
        <>
          <div className="wm-wrap">
            <Wordmark as="h1" />
          </div>
          <JobBlock pic={f.floor ? <FloorSheetDrawing project={plant} anchor={f.floor} link={anchorLink(origin, plant.id, f.floor.id)} form="thumb" /> : undefined} name={f.name}>
            <JobGo to={f.check} />
          </JobBlock>
          <Places kind="job" cells={f.places} />
          <Places
            kind="app"
            cells={[
              { key: 'checks', to: paths.checks },
              { key: 'model', to: paths.model(DEMO_PROJECT_ID) },
              { key: 'settings', to: paths.settings },
            ]}
          />
          <RingedOnPlan />
        </>
      }
      foot={
        <TitleBlock info={false}>
          <Key pictogram="sheet-new" to={paths.newProject}>
            {t('New project', 'नया प्रोजेक्ट')}
          </Key>
          <Key kind="ink" pictogram="station" to={paths.site}>
            {w(WORDS.simSite)}
          </Key>
        </TitleBlock>
      }
    />
  );
}
