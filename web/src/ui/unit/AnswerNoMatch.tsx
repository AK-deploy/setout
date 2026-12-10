import { useState } from 'react';
import type { Project } from '../../../../shared/types';
import type { UnitCheck } from '../../../../shared/unit/types';
import { UNIT_WORDS, sideAnswer, unitSentences } from '../../../../shared/unit/words';
import { WORDS } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { Key } from '../kit';
import { AnswerHead } from './AnswerHead';
import { PlateCompare } from './PlateCompare';
import { PlannedRows } from './PlannedRows';
import { rowsOf } from './rows';
import { SendText } from './SendText';
import { canSend, retakePath } from './state';
import { UnitDrawing, UnitSheet } from './UnitSheet';

/** The fact a screen cannot be written without: when the record lacks it the page stops and says which one, and nothing stands in for it. */
function required<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`The unit check does not hold ${what}, so its screen cannot be drawn.`);
  return value;
}

/**
 * The plate was read and no order line holds it. The whole answer in red pen, the empty level crossed, the plate
 * against the nearest lines with the differing character boxed, then the planned rows. The one key, Tell procurement,
 * opens the text of the check under the rows, to send or to copy; nothing is sent until the person sends it.
 */
export function AnswerNoOrder({ check, project }: { check: UnitCheck; project?: Project }) {
  const { w } = useT();
  const [telling, setTelling] = useState(false);
  const outcome = required(unitSentences(check).outcome, 'an outcome');
  return (
    <UnitSheet
      check={check}
      title={w(outcome)}
      className="s7-noorder"
      head={<AnswerHead words={w(outcome)} kind="noOrder" pen="all" />}
      drawing={<UnitDrawing check={check} {...(project ? { project } : {})} />}
      keys={
        canSend(check, 'check') && !telling ? (
          <Key kind="ink" pictogram="next" onClick={() => setTelling(true)}>
            {w(UNIT_WORDS.tellProcurement)}
          </Key>
        ) : undefined
      }
    >
      <PlateCompare check={check} />
      <PlannedRows rows={rowsOf(check)} />
      {telling ? <SendText check={check} /> : null}
    </UnitSheet>
  );
}

/**
 * The plate could not be read. Covered characters are hatched cells: the picture carries the reason, and the
 * sentences are for a screen reader. A reason no picture carries (glare, out of focus, too small, no plate found)
 * stands as two reason lines: the reason and the next step. Retake is the one key.
 */
export function AnswerCannotRead({ check, project }: { check: UnitCheck; project?: Project }) {
  const { w } = useT();
  const s = unitSentences(check);
  const outcome = required(s.outcome, 'an outcome');
  const reason = required(s.reason, 'the reason the plate cannot be read');
  const nextStep = required(s.nextStep, 'the next step');
  const retake = retakePath(check);
  const pictured = check.plate.reason === 'characters_hidden';
  return (
    <UnitSheet
      check={check}
      title={w(outcome)}
      className="s7-noplate"
      head={<AnswerHead words={w(outcome)} kind="noPlate" pen="cj" />}
      drawing={<UnitDrawing check={check} {...(project ? { project } : {})} />}
      keys={
        retake ? (
          <Key kind="ink" pictogram="retake" to={retake}>
            {w(UNIT_WORDS.retake)}
          </Key>
        ) : undefined
      }
    >
      {pictured ? (
        <p className="sr">
          {w(reason)} {w(nextStep)}
        </p>
      ) : (
        <>
          <p className="u-why">{w(reason)}</p>
          <p className="u-why">{w(nextStep)}</p>
        </>
      )}
      <PlateCompare check={check} />
      <PlannedRows rows={rowsOf(check)} />
    </UnitSheet>
  );
}

/**
 * The model did not answer, or there is none. The word with the broken underline of 'cannot tell' (nothing was
 * measured, so no mark), the reason (the no-model sentence, or the provider's own sentence in English as it was
 * given), and what is planned at the pad. Checking again is offered only when it can help: not with no model
 * connected, not when the budget is reached.
 */
export function AnswerNotAssessed({ check, project }: { check: UnitCheck; project?: Project }) {
  const { w } = useT();
  const said = required(unitSentences(check).notAssessed, 'the not-assessed sentences');
  const again = check.plate.reason === 'no_model' || check.plate.reason === 'budget_reached' ? undefined : retakePath(check);
  return (
    <UnitSheet
      check={check}
      title={w(said.lead)}
      className="s7-none"
      head={<AnswerHead words={w(said.lead)} pen="cj" />}
      drawing={<UnitDrawing check={check} {...(project ? { project } : {})} />}
      keys={
        again ? (
          <Key kind="ink" pictogram="retake" to={again}>
            {w(WORDS.checkAgain)}
          </Key>
        ) : undefined
      }
    >
      {said.why ? (
        <p className="u-why" {...(said.why.englishOnly ? { lang: 'en' } : {})}>
          {w(said.why)}
        </p>
      ) : null}
      <PlannedRows rows={rowsOf(check)} />
    </UnitSheet>
  );
}

/**
 * The two answers the records cannot carry as one of the five: the model is on an order line but nothing tells units
 * apart, or the unit is on an order but has no planned pad. The sentence exists in English only, and is marked so.
 */
export function AnswerSide({ check, project }: { check: UnitCheck; project?: Project }) {
  const { w } = useT();
  const side = required(sideAnswer(check), 'a side answer');
  return (
    <UnitSheet
      check={check}
      title={w(UNIT_WORDS.unitCheck)}
      className="s7-side"
      head={<AnswerHead words={w(UNIT_WORDS.unitCheck)} />}
      drawing={<UnitDrawing check={check} {...(project ? { project } : {})} />}
    >
      <p className="u-why" lang="en">
        {side.en}
      </p>
      <PlateCompare check={check} />
      <PlannedRows rows={rowsOf(check)} />
    </UnitSheet>
  );
}
