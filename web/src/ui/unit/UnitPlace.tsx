import { TWO_PHOTO_PLACE } from '../../../../shared/place/carry';
import { placeWords } from '../../../../shared/place/words';
import type { UnitCheck } from '../../../../shared/unit/types';
import { UNIT_WORDS, unitSentences } from '../../../../shared/unit/words';
import { fill, type Pair } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { paths } from '../../lib/router';
import { Answer, Button, FootBand } from '../kit';
import { PlannedList, ScenePicture, UnitShell } from './parts';
import { plateHalf, retakePath } from './state';

/** The fact a screen cannot be written without: when the record lacks it the page stops and says which one, and nothing stands in for it. */
function required<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`The unit check does not hold ${what}, so its screen cannot be drawn.`);
  return value;
}

/**
 * A photo whose place cannot be stated: no sheet in view, between two pads, at a pad's edge, a pose that is not
 * trusted. The word and the reason, that photo's own margin when it has one, the photograph (with the planned
 * outlines and the aim mark when a sheet was found, with the aim mark only when not), the one next step, and the plate
 * half, which is still answered as far as the plate allows. Nothing is drawn where the unit is: the product knows the
 * aim point and the pads, not the unit's outline.
 */
export function CannotPlace({ check }: { check: UnitCheck }) {
  const { w } = useT();
  if (check.place.status !== 'cannot_place') throw new Error('The unit check was placed, so its screen is not the one for a place that cannot be stated.');
  const words = placeWords(check.place, { twoPhotos: TWO_PHOTO_PLACE });
  const outcome = required(words.outcome, 'the outcome of a place that cannot be stated');
  const reason = required(words.reason, 'the reason the place cannot be stated');
  const nextStep = required(words.nextStep, 'the next step for the place');
  const half = plateHalf(check);
  const retake = retakePath(check);
  // The button of a photo with no sheet starts the photo again; any other reason tries again from where the person stands.
  const word = check.place.reason === 'no_sheet_in_view' ? UNIT_WORDS.tryAgain : UNIT_WORDS.tryAgainHere;
  const foot = retake ? <FootBand main={<Button to={retake}>{w(word)}</Button>} /> : undefined;
  return (
    <UnitShell check={check} {...(foot ? { foot } : {})}>
      <Answer rest={w(reason)}>{w(outcome)}</Answer>
      {words.margin ? (
        <div className="gut">
          <p className="un-q">{w(words.margin)}</p>
        </div>
      ) : null}
      <ScenePicture check={check} alt={w(UNIT_WORDS.unitCheck)} />
      <div className="gut">
        <p className="un-b run">{w(nextStep)}</p>
        {half ? (
          <p className="un-b">
            <span {...(half.englishOnly === true ? { lang: 'en' } : {})}>{w(half)}</span>
          </p>
        ) : null}
      </div>
    </UnitShell>
  );
}

/** A sentence's last mark: the basis of a place reads without one in the wording file, and it follows 'No model call.' */
function ended(text: string, mark: string): string {
  return /[.।]$/.test(text) ? text : `${text}${mark}`;
}

/**
 * A pad that was asked about with no plate: the pad and its level, the photograph with the aim mark, what is planned
 * there, and that no model was called. A place that cannot be stated is the screen of `CannotPlace`.
 */
export function PadPlanned({ check }: { check: UnitCheck }) {
  const { w } = useT();
  if (check.place.status === 'cannot_place') return <CannotPlace check={check} />;
  const words = placeWords(check.place, { twoPhotos: TWO_PHOTO_PLACE });
  const s = unitSentences(check);
  const pad = check.place.pad;
  const head: Pair = pad
    ? { en: fill(UNIT_WORDS.padHead.en, { pad: pad.id, n: pad.level }), hi: fill(UNIT_WORDS.padHead.hi, { pad: pad.id, n: pad.level }) }
    : required(words.line, 'the place sentence');
  const quiet: Pair = {
    en: `${UNIT_WORDS.noModelCall.en} ${ended(words.basisShort.en, '.')}`,
    hi: `${UNIT_WORDS.noModelCall.hi} ${ended(words.basisShort.hi, '।')}`,
  };
  const foot = <FootBand main={<Button to={paths.units(check.projectId, check.anchorId ?? check.place.sheet)}>{w(UNIT_WORDS.checkAUnit)}</Button>} />;
  return (
    <UnitShell check={check} foot={foot}>
      <Answer>{w(head)}</Answer>
      <ScenePicture check={check} alt={w(UNIT_WORDS.unitCheck)} />
      <div className="gut">
        {s.plannedList.length > 0 ? (
          <>
            <p className="un-q un-b">{w(UNIT_WORDS.plannedHere)}</p>
            <PlannedList check={check} />
          </>
        ) : null}
        <p className="un-q un-b">{w(quiet)}</p>
      </div>
    </UnitShell>
  );
}
