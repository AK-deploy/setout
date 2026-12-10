import type { ReactNode } from 'react';
import { isFloorSheet } from '../../../../shared/place/sheet';
import type { Anchor, Project } from '../../../../shared/types';
import { WORDS } from '../../../../shared/words';
import type { CameraRefusal } from '../../check/problem';
import { useT } from '../../lib/i18n';
import { paths } from '../../lib/router';
import { planGrid } from '../draw/run';
import { StationPlan } from '../draw/StationPlan';
import { PhoneHandoff, SheetMark, StationSketch } from '../draw/StationSketch';
import { Notice, Pictogram, ScaleBar, StateMessage } from '../kit';
import { sheetRoom } from '../unit/arrival';
import { CAP, cameraWords, sheetParts, tell, type Line, type T } from './words';
import './cam.css';

/** A line of the screen as text, and the language mark it needs: a sentence that exists in English only is marked. */
function said(line: Line, t: T): { text: string; lang?: 'en' } {
  return 'en' in line ? { text: line.en, lang: 'en' } : { text: tell(t, line.pair, line.vars) };
}

/** The head of the page before the camera: the sheet's mark at poster size, beside it the room and, when the sheet is drawn down, its scale. */
export function StartHead({ anchor }: { anchor: Anchor }) {
  const { lang, t } = useT();
  const parts = sheetParts(anchor, lang);
  const name = isFloorSheet(anchor) ? sheetRoom(anchor, lang) : parts.where || parts.what;
  return (
    <div className="mk">
      <SheetMark id={anchor.id} />
      <div className="mk-side">
        <h1 className="t-title mk-room">{name}</h1>
        {anchor.scaleDown > 1 ? (
          <ScaleBar
            width={88}
            ratio={`1:${anchor.scaleDown}`}
            name={t(`Scale 1 to ${anchor.scaleDown}`, `स्केल 1:${anchor.scaleDown}`)}
          />
        ) : null}
      </div>
    </div>
  );
}

/**
 * The field of the page before the camera: the sheet lying on the board (a floor sheet, with the setting-out sketch the first
 * time on a phone) or the plan of where to stand (a sheet on a stand). A camera that would not start and a missing model
 * are the only sentences.
 */
export function StartField(props: {
  project: Project;
  anchor: Anchor;
  /** the text of the sheet's code */
  link: string;
  /** this phone's camera has been measured */
  calibrated: boolean;
  wide: boolean;
  /** Print is offered (not after a scan on a phone) */
  print: boolean;
  refusal?: CameraRefusal;
  noModel: boolean;
  /** another station of the plan was pressed (a structure sheet) */
  onStation?: (id: string) => void;
}) {
  const { project, anchor, link, calibrated, wide, print, refusal, noModel, onStation } = props;
  const { lang, t, w } = useT();

  let drawing: ReactNode = null;
  if (isFloorSheet(anchor)) {
    drawing = (
      <StationSketch
        project={project}
        anchor={anchor}
        link={link}
        stations={!calibrated && !wide}
        {...(print ? { print: { href: paths.sheets(project.id), icon: <Pictogram name="print" width={28} height={28} /> } } : {})}
      />
    );
  } else if (anchor.kind === 'upright' && anchor.stand) {
    const stations = project.anchors.flatMap((a) =>
      a.kind === 'upright' && a.stand
        ? [
            {
              id: a.id,
              eye: [a.stand.eye[0], a.stand.eye[2]] as [number, number],
              target: [a.stand.target[0], a.stand.target[2]] as [number, number],
              name: sheetParts(a, lang).where,
            },
          ]
        : [],
    );
    drawing = (
      <StationPlan
        {...planGrid(project)}
        stations={stations}
        value={anchor.id}
        onChange={(id) => onStation?.(id)}
        label={t('Where to stand', 'कहाँ खड़े हों')}
      />
    );
  }

  let failure: ReactNode = null;
  if (refusal) {
    const words = cameraWords(refusal);
    const head = said(words.head, t);
    const todo = words.todo ? said(words.todo, t) : undefined;
    failure = (
      <div className="s6-note">
        <StateMessage
          alert
          lang={head.lang}
          what={head.text}
          todo={todo ? (todo.lang ? <span lang={todo.lang}>{todo.text}</span> : todo.text) : undefined}
        />
      </div>
    );
  }

  return (
    <>
      <div className="s6f">{drawing}</div>
      {failure}
      {noModel ? (
        <Notice className="s6-note">
          {w(WORDS.noModelHead)} {tell(t, CAP.willNotLook)}
        </Notice>
      ) : null}
    </>
  );
}

/** The sheet's own code in a 4 px ink frame, for a laptop: it hands the page to a phone. */
export function StartPanel({ link }: { link: string }) {
  return <PhoneHandoff link={link} />;
}
