import type { ReactNode } from 'react';
import { TWO_PHOTO_PLACE } from '../../../../shared/place/carry';
import { placeWords } from '../../../../shared/place/words';
import type { Project } from '../../../../shared/types';
import type { UnitCheck } from '../../../../shared/unit/types';
import { UNIT_WORDS, unitSentences } from '../../../../shared/unit/words';
import { fill, type Pair } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { paths } from '../../lib/router';
import { WaitString } from '../draw/WaitString';
import { Key } from '../kit';
import { AnswerHead } from './AnswerHead';
import { PlannedRows } from './PlannedRows';
import { PlateCompare } from './PlateCompare';
import { rowsOf } from './rows';
import { plateHalf, retakePath } from './state';
import { UnitDrawing, UnitSheet } from './UnitSheet';
import { WidenFrame } from './WidenFrame';

/** The fact a screen cannot be written without: when the record lacks it the page stops and says which one, and nothing stands in for it. */
function required<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`The unit check does not hold ${what}, so its screen cannot be drawn.`);
  return value;
}

/**
 * The parts of a place that cannot be stated: its outcome, and either the picture of the missing sheet ('no sheet in
 * view' only) or the reason lines (the reason, that photo's own margin when it has one, the next step).
 */
function placeParts(check: UnitCheck, w: (pair: Pair) => string): { outcome: Pair; drawing: ReactNode; why: ReactNode } {
  const place = check.place;
  if (place.status !== 'cannot_place') throw new Error('The unit check was placed, so its screen is not the one for a place that cannot be stated.');
  const words = placeWords(place, { twoPhotos: TWO_PHOTO_PLACE });
  const outcome = required(words.outcome, 'the outcome of a place that cannot be stated');
  const reason = required(words.reason, 'the reason the place cannot be stated');
  const nextStep = required(words.nextStep, 'the next step for the place');
  const pictured = place.reason === 'no_sheet_in_view';
  return {
    outcome,
    drawing: pictured ? <WidenFrame check={check} /> : undefined,
    why: pictured ? null : (
      <>
        <p className="u-why">{w(reason)}</p>
        {words.margin ? <p className="u-why">{w(words.margin)}</p> : null}
        <p className="u-why">{w(nextStep)}</p>
      </>
    ),
  };
}

/**
 * A photo whose place cannot be stated: the answer with its broken underline and the level in broken line with a red
 * cross, the photograph (the widening viewfinder and the missing sheet for 'no sheet in view', the reason lines for any
 * other reason), the unit's row and the comparison, and the plate half where it is its own sentence. `Retake` alone.
 */
export function AnswerCannotPlace({ check, project }: { check: UnitCheck; project?: Project }) {
  const { w } = useT();
  const p = placeParts(check, w);
  const half = plateHalf(check);
  const retake = retakePath(check);
  return (
    <UnitSheet
      check={check}
      title={w(p.outcome)}
      className="s7-cannot"
      {...(project ? { project } : {})}
      head={<AnswerHead words={w(p.outcome)} kind="cannot" pen="cj" />}
      drawing={p.drawing ?? <UnitDrawing check={check} {...(project ? { project } : {})} />}
      keys={
        retake ? (
          <Key kind="ink" pictogram="retake" to={retake}>
            {w(UNIT_WORDS.retake)}
          </Key>
        ) : undefined
      }
    >
      {p.why}
      <PlannedRows rows={rowsOf(check)} />
      <PlateCompare check={check} />
      {half && check.outcome !== 'cannot_place' ? (
        <p className="u-why" {...(half.englishOnly === true ? { lang: 'en' } : {})}>
          {w(half)}
        </p>
      ) : null}
    </UnitSheet>
  );
}

/**
 * A pad that was asked about with no plate: the pad and its level, the pad drawing with no unit box, what is planned
 * there, and one key to check a unit. No mark: no answer was asked for. A place that cannot be stated is the screen of
 * `AnswerCannotPlace`.
 */
export function AnswerPad({ check, project }: { check: UnitCheck; project?: Project }) {
  const { w } = useT();
  if (check.place.status === 'cannot_place') return <AnswerCannotPlace check={check} {...(project ? { project } : {})} />;
  const pad = check.place.pad;
  const head: Pair = pad
    ? { en: fill(UNIT_WORDS.padHead.en, { pad: pad.id, n: pad.level }), hi: fill(UNIT_WORDS.padHead.hi, { pad: pad.id, n: pad.level }) }
    : UNIT_WORDS.unitCheck;
  return (
    <UnitSheet
      check={check}
      title={w(head)}
      className="s7-pad"
      head={<AnswerHead words={w(head)} />}
      drawing={<UnitDrawing check={check} {...(project ? { project } : {})} />}
      keys={
        <Key kind="ink" pictogram="camera" to={paths.units(check.projectId, check.anchorId ?? check.place.sheet)}>
          {w(UNIT_WORDS.checkAUnit)}
        </Key>
      }
    >
      <PlannedRows rows={rowsOf(check)} />
    </UnitSheet>
  );
}

/**
 * The page while the plate is being read: the place as soon as it is known, the planned rows, and the wait's string
 * along the title block's top rule. No answer, no mark and no key: nothing provisional is shown.
 */
export function AnswerReading({ check, project }: { check: UnitCheck; project?: Project }) {
  const { t, w } = useT();
  let head: ReactNode;
  let title: string;
  let drawing: ReactNode;
  let why: ReactNode = null;
  if (check.place.status === 'cannot_place') {
    const p = placeParts(check, w);
    title = w(p.outcome);
    head = <AnswerHead words={title} kind="cannot" pen="cj" />;
    drawing = p.drawing ?? <UnitDrawing check={check} {...(project ? { project } : {})} />;
    why = p.why;
  } else {
    const pad = check.place.pad;
    const headWords: Pair = pad
      ? { en: fill(UNIT_WORDS.padHead.en, { pad: pad.id, n: pad.level }), hi: fill(UNIT_WORDS.padHead.hi, { pad: pad.id, n: pad.level }) }
      : UNIT_WORDS.unitCheck;
    title = w(headWords);
    head = <AnswerHead words={title} />;
    drawing = <UnitDrawing check={check} {...(project ? { project } : {})} />;
    const line = pad ? undefined : unitSentences(check).placeLine;
    why = line ? <p className="u-why">{w(line)}</p> : null;
  }
  return (
    <UnitSheet check={check} title={title} className="s7-reading" head={head} drawing={drawing} details={false}>
      {why}
      <PlannedRows rows={rowsOf(check)} />
      <div className="u-wait">
        <WaitString />
      </div>
      <p className="sr" role="status">
        {t('Checking', 'जाँच चल रही है')}
      </p>
    </UnitSheet>
  );
}
