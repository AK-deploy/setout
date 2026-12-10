import { type CSSProperties, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { PLANT_PROJECT_ID, SAMPLE_JOB } from '../../../shared/place/sample';
import { isFloorSheet } from '../../../shared/place/sheet';
import { anchorLink } from '../../../shared/qr/link';
import type { Anchor, Project } from '../../../shared/types';
import { ApiFailure } from '../lib/api';
import { useT } from '../lib/i18n';
import { rememberJob, useProject } from '../lib/project';
import { Link, paths } from '../lib/router';
import { FailureState, Key, LoadingState, NotFoundState, Notice, ScaleBar, Sheet, StatePage, TitleBlock } from './kit';
import { FloorSheetDrawing } from './draw/FloorSheetDrawing';
import { A4Sheet } from './setup/A4Sheet';
import { FloorSheet } from './setup/FloorSheet';
import { Plates } from './setup/Plates';
import { atWords, isLocalHost } from './setup/sheet';
import { floorPlace, jobWords } from './start/jobs';
import { unitsPathFromApp } from './unit/arrival';
import './start/sheets.css';

/** A4 is 794 px wide at 96 dpi. */
const A4_PX = 794;

/** The page's own address; nothing where there is no window (a page drawn to a string). */
const ORIGIN = () => (typeof location === 'undefined' ? '' : location.origin);
const HOST = () => (typeof location === 'undefined' ? '' : location.host);

/** What a sheet prints as: a sheet with a floor is the floor sheet at 1:50, never the desk layout; every other sheet is the QR sheet. */
function PrintedSheet({ project, anchor, link, printed }: { project: Project; anchor: Anchor; link: string; printed: Date }) {
  return isFloorSheet(anchor) ? <FloorSheet project={project} anchor={anchor} link={link} /> : <A4Sheet project={project} anchor={anchor} link={link} printed={printed} />;
}

/** A printed A4 page shown on the desk, scaled to its column. Decoration: the link round it names the sheet. */
function A4OnDesk({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState<number>();
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const measure = () => setScale(Math.min(0.7, Math.max(0.2, el.clientWidth / A4_PX)));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="sh-fit" ref={box}>
      <div className="sh-a4" aria-hidden="true" style={scale !== undefined ? ({ '--sh-scale': scale } as CSSProperties) : undefined}>
        <div className="sh-a4-page">{children}</div>
      </div>
    </div>
  );
}

/** The QR sheets of a project: every sheet as it prints, on the desk, and the one key that prints them. */
export function Sheets({ projectId }: { projectId: string }) {
  const loaded = useProject(projectId);
  if (loaded.state === 'loading')
    return (
      <StatePage>
        <LoadingState />
      </StatePage>
    );
  if (loaded.state === 'error')
    return (
      <StatePage>{loaded.failure instanceof ApiFailure && loaded.failure.status === 404 ? <NotFoundState /> : <FailureState failure={loaded.failure} onRetry={() => location.reload()} />}</StatePage>
    );
  return <SheetsOf project={loaded.project} />;
}

function SheetsOf({ project }: { project: Project }) {
  const { t, lang } = useT();
  const names = jobWords(project, lang);
  const n = project.anchors.length;
  const title = t('QR sheets', 'QR शीट');
  /** The table boxes of the sample job, and no other project's: their plates are a page after the sheets. */
  const boxes = project.id === PLANT_PROJECT_ID && SAMPLE_JOB.tableBoxes !== undefined && SAMPLE_JOB.tableBoxes.length > 0 ? SAMPLE_JOB.tableBoxes : undefined;
  const printed = useMemo(() => new Date(), []);
  useEffect(() => {
    rememberJob({ id: project.id, name: project.name });
  }, [project.id, project.name]);
  const link = (a: Anchor) => anchorLink(ORIGIN(), project.id, a.id);
  /** The words of a sheet's caption in the page's language when the Hindi exists, else the English, marked as English. */
  const place = (a: Anchor) => {
    const words = isFloorSheet(a) ? floorPlace(project, a) : atWords(a);
    return lang === 'hi' && words[1] !== undefined ? { text: words[1], lang: 'hi' } : { text: words[0].charAt(0).toUpperCase() + words[0].slice(1), lang: 'en' };
  };
  const local = isLocalHost(HOST()) ? <Notice className="pr-local">{t('These codes point to this computer; a phone cannot open them.', 'ये कोड इसी कंप्यूटर पर खुलते हैं; फ़ोन इन्हें नहीं खोल सकता।')}</Notice> : null;

  const items = project.anchors.map((a) => {
    const at = place(a);
    const floor = isFloorSheet(a);
    return (
      <li key={a.id} className="sh-one">
        <Link
          className="sh-go"
          to={floor ? unitsPathFromApp(project.id, a.id) : paths.live(project.id, a.id)}
          aria-label={floor ? t(`Floor sheet ${a.id} as it prints`, `फ़्लोर शीट ${a.id}, जैसी छपेगी`) : t(`Sheet ${a.id} as it prints`, `शीट ${a.id}, जैसी छपेगी`)}
        >
          {floor ? (
            <FloorSheetDrawing project={project} anchor={a} link={link(a)} />
          ) : (
            <A4OnDesk>
              <PrintedSheet project={project} anchor={a} link={link(a)} printed={printed} />
            </A4OnDesk>
          )}
        </Link>
        <div className="sh-tb">
          <span className="sh-mark">{a.id}</span>
          <p className="sh-name">
            <span className="t-title" lang={at.lang}>
              {at.text}
            </span>
            {floor ? (
              <ScaleBar width={88} ratio="1:50" name={t('Scale 1 to 50', 'स्केल 1:50')} />
            ) : a.kind === 'desk' ? (
              <ScaleBar width={88} ratio={`1:${a.scaleDown}`} name={t(`Scale 1 to ${a.scaleDown}`, `स्केल 1:${a.scaleDown}`)} />
            ) : null}
          </p>
        </div>
      </li>
    );
  });
  if (boxes !== undefined)
    items.push(
      <li key="plates" className="sh-one">
        <A4OnDesk>
          <Plates boxes={boxes} />
        </A4OnDesk>
        <div className="sh-tb">
          <p className="sh-name">
            <span className="t-title">{t('Plates', 'प्लेटें')}</span>
          </p>
        </div>
      </li>,
    );

  return (
    <>
      <div className="pr-screen">
        <Sheet
          className="sheets"
          title={title}
          h1={title}
          field={
            <>
              {local}
              <ul className="sh-list">{items}</ul>
            </>
          }
          foot={
            <TitleBlock back={paths.home} title={title} sub={names.name} mark={n} markName={t(`${n} sheet${n === 1 ? '' : 's'}`, `${n} शीट`)}>
              <Key kind="ink" pictogram="print" onClick={() => window.print()}>
                {t('Print', 'प्रिंट')}
              </Key>
            </TitleBlock>
          }
        />
      </div>
      <div className="pr-print">
        {project.anchors.map((a) => (
          <PrintedSheet key={a.id} project={project} anchor={a} link={link(a)} printed={printed} />
        ))}
        {boxes !== undefined && <Plates boxes={boxes} />}
      </div>
    </>
  );
}
