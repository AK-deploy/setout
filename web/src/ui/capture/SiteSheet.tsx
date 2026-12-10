import type { ReactNode } from 'react';
import type { Project } from '../../../../shared/types';
import { WORDS } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { jobWords } from '../start/jobs';
import { paths } from '../../lib/router';
import { Key, Notice, Sheet, TitleBlock, cx } from '../kit';
import { StationPlan } from '../draw/StationPlan';
import { planGrid } from '../draw/run';
import { FloorStaff } from './FloorStaff';
import { PlumbWait } from './PlumbWait';
import { TurnMark } from './TurnMark';
import { SITE } from './site-words';
import { sheetParts, tell } from './words';
import './site.css';

export interface SiteSheetProps {
  project: Project;
  spot: string;
  onSpot: (id: string) => void;
  storey: number | 'all';
  onStorey: (value: number | 'all') => void;
  /** looking round; a check is out; its answer is in and the string is closing */
  phase: 'looking' | 'waiting' | 'done';
  expectedMs: number;
  noModel: boolean;
  /** this browser cannot draw the scene */
  unsupported: boolean;
  /** the scene itself (SiteView), given by the page */
  scene: ReactNode;
  onTurn: (dir: -1 | 1) => void;
  onCheck: () => void;
  onStop: () => void;
  onClosed: () => void;
}

/**
 * The virtual site as one sheet (S2): the scene with the floor staff at its left edge and the turn mark on it, the plan
 * of stations under it (beside it on a laptop), and the title block that carries the one key. While a check runs the
 * scene stands still, the staff is inert and the plan gives way to the plumb bob. No 3D and no request in here.
 */
export function SiteSheet(props: SiteSheetProps) {
  const { project, spot, onSpot, storey, onStorey, phase, expectedMs, noModel, unsupported, scene, onTurn, onCheck, onStop, onClosed } = props;
  const { t, w, lang } = useT();
  const title = tell(t, SITE.title);
  const waiting = phase !== 'looking';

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

  const titleBlock = (
    <TitleBlock back={paths.home} title={title} sub={jobWords(project, lang).name} mark={spot} markName={tell(t, SITE.station, { id: spot })}>
      {unsupported ? null : waiting ? (
        <Key onClick={onStop}>{tell(t, SITE.stop)}</Key>
      ) : (
        <Key kind="ink" pictogram="station" onClick={onCheck}>
          {tell(t, SITE.check)}
        </Key>
      )}
    </TitleBlock>
  );

  if (unsupported) {
    return (
      <Sheet
        className="s2"
        title={title}
        field={
          <div className="state-page">
            <section className="state" role="alert">
              <h1 className="state-what">{tell(t, SITE.no3d)}</h1>
            </section>
          </div>
        }
        foot={titleBlock}
      />
    );
  }

  return (
    <Sheet
      className={cx('s2', waiting && 'is-wait')}
      title={title}
      h1={title}
      field={
        <div className="sc">
          <FloorStaff project={project} value={storey} onChange={onStorey} {...(waiting ? { inert: true } : {})} />
          <div className="pic scene">
            {scene}
            {waiting ? null : <TurnMark onTurn={onTurn} />}
          </div>
        </div>
      }
      panel={
        waiting ? (
          <PlumbWait expectedMs={expectedMs} {...(phase === 'done' ? { done: true } : {})} onClosed={onClosed} />
        ) : (
          <>
            {noModel ? <Notice>{w(WORDS.noModelHead)}</Notice> : null}
            <StationPlan {...planGrid(project)} stations={stations} value={spot} onChange={onSpot} label={tell(t, SITE.whereToStand)} />
          </>
        )
      }
      foot={titleBlock}
    />
  );
}
