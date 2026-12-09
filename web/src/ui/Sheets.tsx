import { type CSSProperties, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { PLANT_PROJECT_ID, SAMPLE_JOB } from '../../../shared/place/sample';
import { floorSheetPrint, isFloorSheet } from '../../../shared/place/sheet';
import { anchorLink } from '../../../shared/qr/link';
import type { Anchor, Project } from '../../../shared/types';
import { WORDS } from '../../../shared/words';
import { ApiFailure } from '../lib/api';
import { useT } from '../lib/i18n';
import { useProject } from '../lib/project';
import { Link, paths, useQuery, withQuery } from '../lib/router';
import { Answer, Button, FootBand, Header, LoadingState, NotFoundState, Notice, PhonePage, StatePage, TextButton, WidePage, FailureState, useFrame } from './kit';
import { A4Sheet } from './setup/A4Sheet';
import { FloorSheet } from './setup/FloorSheet';
import { Plates } from './setup/Plates';
import { atWords, countSheets, fixWords, isLocalHost, pageOf } from './setup/sheet';

/** A4 is 794 px wide at 96 dpi. */
const A4_PX = 794;
/** A4 landscape is 1123 px wide at 96 dpi. */
const A4_LAND_PX = 1123;

/** The page's own address; nothing where there is no window (a page drawn to a string). */
const ORIGIN = () => (typeof location === 'undefined' ? '' : location.origin);
const HOST = () => (typeof location === 'undefined' ? '' : location.host);

/** What a sheet prints as: a sheet with a floor is the floor sheet at 1:50, never the desk layout; every other sheet is the QR sheet. */
function PrintedSheet({ project, anchor, link, printed, current }: { project: Project; anchor: Anchor; link: string; printed: Date; current?: boolean }) {
  return isFloorSheet(anchor) ? <FloorSheet project={project} anchor={anchor} link={link} current={current} /> : <A4Sheet project={project} anchor={anchor} link={link} printed={printed} current={current} />;
}

/** The address of the plates page, which is a page of the sheets list and no sheet of the project. */
const PLATES = 'plates';

/** The chosen page as it will print, in a box that says what it is. On a phone it is scaled to the column. */
function Preview({ label, land, fit, children }: { label: string; land: boolean; fit: boolean; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState<number>();
  useEffect(() => {
    const el = box.current;
    if (!fit || !el) return undefined;
    const measure = () => setScale(Math.max(0.2, (el.clientWidth - 32) / (land ? A4_LAND_PX : A4_PX)));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [fit, land]);
  return (
    <div className="pr-fit" ref={box} data-fit={fit ? '' : undefined}>
      <div className={land ? 'pr-prev pr-prev--land' : 'pr-prev'} role="img" aria-label={label} style={fit && scale !== undefined ? ({ '--pr-scale': scale } as CSSProperties) : undefined}>
        <div className="pr-prev-page" aria-hidden="true">
          {children}
        </div>
      </div>
    </div>
  );
}

/** The QR sheets of a project: what there is to print, one sheet shown as it will print, and the printing. */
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

/** A floor sheet's row names its level or room as the data gives it, without the sheet's id in front, with the Hindi the sheet prints. */
function floorAtWords(project: Project, anchor: Anchor): readonly [string] | readonly [string, string] {
  const en = anchor.label.startsWith(`${anchor.id}, `) ? anchor.label.slice(anchor.id.length + 2) : anchor.label;
  const first = floorSheetPrint(project, anchor).captions[0];
  return first !== undefined && first.en === en ? [en, first.hi] : [en];
}

function SheetsOf({ project }: { project: Project }) {
  const { t, lang } = useT();
  const frame = useFrame();
  const query = useQuery();
  const chosen = pageOf(project.anchors, query.get('s'));
  /** The table boxes of the sample job, and no other project's: their plates are a page after the sheets. */
  const boxes = project.id === PLANT_PROJECT_ID && SAMPLE_JOB.tableBoxes !== undefined && SAMPLE_JOB.tableBoxes.length > 0 ? SAMPLE_JOB.tableBoxes : undefined;
  const onPlates = boxes !== undefined && query.get('s') === PLATES;
  const printed = useMemo(() => new Date(), []);
  const prints = useRef<HTMLDivElement>(null);
  if (!chosen) return null;
  const n = project.anchors.length;
  const link = (a: Anchor) => anchorLink(ORIGIN(), project.id, a.id);
  const print = (which: 'all' | 'one') => {
    if (prints.current) prints.current.dataset.print = which;
    window.print();
  };
  const printAll = t(`Print all ${n}`, `सभी ${n} प्रिंट करें`);
  const printOne = t('Print this one', 'यही प्रिंट करें');
  const title = t('QR sheets', 'QR शीट');

  /** A line of the row in the page's language when the Hindi exists, else the English, marked as English. */
  const said = (words: readonly [string] | readonly [string, string]) => (lang === 'hi' && words[1] !== undefined ? { text: words[1], lang: 'hi' } : { text: words[0], lang: 'en' });

  const rows = (
    <ol className="pr-rows" aria-label={t('Sheets in this project', 'इस प्रोजेक्ट की शीट')}>
      {project.anchors.map((a) => {
        const at = said(isFloorSheet(a) ? floorAtWords(project, a) : atWords(a));
        const fix = said(fixWords(a));
        return (
          <li key={a.id}>
            <Link className="pr-row" to={withQuery(paths.sheets(project.id), { s: a.id })} aria-current={!onPlates && a.id === chosen.id ? 'true' : undefined}>
              <b>{a.id}</b>
              <span>
                <span className="pr-at" lang={at.lang}>
                  {at.text}
                </span>
                <span className="pr-fix" lang={fix.lang}>
                  {fix.text}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
      {boxes !== undefined && (
        <li>
          <Link className="pr-row" to={withQuery(paths.sheets(project.id), { s: PLATES })} aria-current={onPlates ? 'true' : undefined}>
            <b />
            <span>
              <span className="pr-at" lang={lang}>
                {t('Plates', 'प्लेटें')}
              </span>
              <span className="pr-fix" lang={lang}>
                {t(WORDS.sample.en, WORDS.sample.hi)}
              </span>
            </span>
          </Link>
        </li>
      )}
    </ol>
  );
  const local = isLocalHost(HOST()) ? <Notice className="pr-local">{t('These codes point to this computer; a phone cannot open them.', 'ये कोड इसी कंप्यूटर पर खुलते हैं; फ़ोन इन्हें नहीं खोल सकता।')}</Notice> : null;
  const answer = <Answer rest={t('Print at 100%, not fit to page.', '100% पर प्रिंट करें, पेज में फ़िट पर नहीं।')}>{t(...countSheets(n))}</Answer>;
  const model = (
    <p className="pr-more">
      <TextButton to={paths.model(project.id)}>{t('Open the model', 'मॉडल खोलें')}</TextButton>
    </p>
  );
  const preview = (
    <>
      {onPlates ? (
        <Preview label={t('Preview of the plates', 'प्लेटों का प्रीव्यू')} land={false} fit={frame === 'phone'}>
          <Plates boxes={boxes} />
        </Preview>
      ) : (
        <Preview label={t(`Preview of sheet ${chosen.id}`, `शीट ${chosen.id} का प्रीव्यू`)} land={isFloorSheet(chosen)} fit={frame === 'phone' || isFloorSheet(chosen)}>
          <PrintedSheet project={project} anchor={chosen} link={link(chosen)} printed={printed} />
        </Preview>
      )}
      <p className="q pr-note">{t('The preview is not to scale.', 'प्रीव्यू पैमाने पर नहीं है।')}</p>
      {!onPlates && (
        <p className="pr-more">
          <TextButton to={paths.live(project.id, chosen.id)}>{t('Open this sheet’s page', 'इस शीट का पेज खोलें')}</TextButton>
        </p>
      )}
    </>
  );

  return (
    <>
      {frame === 'wide' ? (
        <WidePage
          title={title}
          className="pr-wide pr-screen"
          pic={preview}
          act={
            <>
              <Button onClick={() => print('all')}>{printAll}</Button>
              <Button kind="paper" onClick={() => print('one')}>
                {printOne}
              </Button>
            </>
          }
        >
          <Header project={project.name} place={project.place} />
          {answer}
          {rows}
          {local}
          {model}
        </WidePage>
      ) : (
        <PhonePage
          title={title}
          className="pr-phone pr-screen"
          header={<Header project={project.name} place={project.place} />}
          foot={
            <FootBand
              main={<Button onClick={() => print('all')}>{printAll}</Button>}
              other={
                <Button kind="alt" onClick={() => print('one')}>
                  {printOne}
                </Button>
              }
            />
          }
        >
          {answer}
          {rows}
          {local}
          {preview}
          {model}
        </PhonePage>
      )}
      <div className="pr-print" ref={prints}>
        {project.anchors.map((a) => (
          <PrintedSheet key={a.id} project={project} anchor={a} link={link(a)} printed={printed} current={!onPlates && a.id === chosen.id} />
        ))}
        {boxes !== undefined && <Plates boxes={boxes} current={onPlates} />}
      </div>
    </>
  );
}
