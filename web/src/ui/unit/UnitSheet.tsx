import type { ReactNode } from 'react';
import { floorSheetId } from '../../../../shared/place/sheet';
import { whereText } from '../../../../shared/words';
import type { Project } from '../../../../shared/types';
import type { UnitCheck } from '../../../../shared/unit/types';
import { UNIT_WORDS } from '../../../../shared/unit/words';
import { useT } from '../../lib/i18n';
import { Link, paths, withQuery } from '../../lib/router';
import { PadDrawing } from '../draw/PadDrawing';
import { padDrawingOf } from '../draw/pad';
import { Pictogram, Sheet, TitleBlock, cx } from '../kit';
import { jobName } from './arrival';
import { ScenePicture } from './parts';
import { retakePath } from './state';
import './answer.css';

/** What a sighted person learns from the pad drawing, in the page's language. Empty for a place that was not stated on a floor sheet: there is no pad drawing then. */
export function drawingLabel(check: Pick<UnitCheck, 'place' | 'unit' | 'outcome'>, t: (en: string, hi: string) => string): string {
  const place = check.place;
  if (place.status !== 'placed') return '';
  const sheet = place.sheet;
  if (!place.pad) return t(`Floor sheet ${sheet}`, `फ़्लोर शीट ${sheet}`);
  const pad = place.pad.id;
  const { plannedPad: pp, plannedLevel } = check.unit ?? {};
  if (check.outcome === 'right_model_planned_elsewhere' && pp !== undefined && plannedLevel !== undefined) {
    const ps = floorSheetId(plannedLevel);
    return t(`Floor sheet ${sheet}. The unit stands on pad ${pad}; it is planned on pad ${pp}, sheet ${ps}.`, `फ़्लोर शीट ${sheet}। यूनिट पैड ${pad} पर है; वह पैड ${pp}, शीट ${ps} पर तय है।`);
  }
  return t(`Floor sheet ${sheet}. The unit stands on pad ${pad}; the aim mark is on it.`, `फ़्लोर शीट ${sheet}। यूनिट पैड ${pad} पर है; निशाना उसी पर है।`);
}

/** The room a unit answer is titled with: the place's room, else the room of the sheet the photograph was taken at (when the project is loaded); undefined when neither is known. */
export function roomOfCheck(check: Pick<UnitCheck, 'place' | 'anchorId'>, project: Project | undefined, lang: 'en' | 'hi'): string | undefined {
  const placed = lang === 'hi' ? (check.place.roomHi ?? check.place.room) : check.place.room;
  const sheetRoom = check.anchorId ? project?.anchors.find((a) => a.id === check.anchorId)?.floor?.room : undefined;
  return placed ?? (sheetRoom !== undefined ? whereText(sheetRoom, lang) : undefined);
}

/** The drawing of a unit answer: the pad drawing when the check was placed on a floor sheet of a project that is loaded; otherwise the photograph that was taken. */
export function UnitDrawing({ check, project }: { check: UnitCheck; /** the check's project, when it could be loaded */ project?: Project }) {
  const { t, w } = useT();
  if (project && padDrawingOf(check, project)) {
    return (
      <div className="u-draw">
        <PadDrawing check={check} project={project} label={drawingLabel(check, t)} />
      </div>
    );
  }
  return (
    <div className="u-photo pic">
      <ScenePicture check={check} alt={w(UNIT_WORDS.unitCheck)} />
    </div>
  );
}

/**
 * The sheet of a unit answer, one markup for the phone and the laptop: the head (the answer), the drawing or the
 * photograph, the panel (the screen's children, then the row that opens Details) and the title block with the room,
 * the job and the sheet's mark.
 */
export function UnitSheet(props: {
  check: UnitCheck;
  /** the tab's title: the answer */
  title: string;
  /** the screen's own class: 's7-right', 's7-elsewhere', 's7-noorder', 's7-noplate', 's7-cannot', ... */
  className: string;
  head: ReactNode;
  drawing: ReactNode;
  /** the keys of the title block, the main one inked and last */
  keys?: ReactNode;
  /** false: no row to the Details sheet (while the plate is being read) */
  details?: boolean;
  /** the check's project, when it could be loaded: a place that cannot be stated still names the room of the sheet it was taken at */
  project?: Project;
  children?: ReactNode;
}) {
  const { check, title, className, head, drawing, keys, details, project, children } = props;
  const { t, w, lang } = useT();
  const room = roomOfCheck(check, project, lang);
  const sheet = check.anchorId ?? check.place.sheet;
  return (
    <Sheet
      title={title}
      className={cx('s7', className)}
      head={
        <div className="u-top" data-outcome={check.outcome ?? check.plate.status}>
          {head}
        </div>
      }
      field={drawing}
      panel={
        <>
          {children}
          {details === false ? null : (
            <Link className="u-details" to={withQuery(paths.unit(check.id), { show: 'record' })}>
              <Pictogram name="doc" />
              <span>{t('Details', 'ब्योरा')}</span>
            </Link>
          )}
        </>
      }
      foot={
        <TitleBlock back={retakePath(check) ?? paths.home} title={room ?? w(UNIT_WORDS.unitCheck)} sub={jobName(check.projectName, lang)} {...(sheet ? { mark: sheet, markName: t(`Sheet ${sheet}`, `शीट ${sheet}`) } : {})}>
          {keys}
        </TitleBlock>
      }
    />
  );
}
