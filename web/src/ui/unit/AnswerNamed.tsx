import type { Project } from '../../../../shared/types';
import type { UnitCheck } from '../../../../shared/unit/types';
import { UNIT_WORDS, unitSentences } from '../../../../shared/unit/words';
import { WORDS } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { AnswerHead } from './AnswerHead';
import { PlannedRows } from './PlannedRows';
import { PlateCompare } from './PlateCompare';
import { rowsOf } from './rows';
import { UnitDrawing, UnitSheet } from './UnitSheet';
import { useDecide } from './useDecide';

/** The fact a screen cannot be written without: when the record lacks it the page stops and says which one, and nothing stands in for it. */
function required<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`The unit check does not hold ${what}, so its screen cannot be drawn.`);
  return value;
}

/**
 * The two answers that name a unit, one screen: right unit in the right place, and right model planned elsewhere.
 * The answer with its level, the pad drawing, then the panel: the comparison first and the rows after for a right unit,
 * the place rows first and the comparison after for a unit planned elsewhere (the news in the first screenful), and the
 * two keys that decide the one proposal.
 */
export function AnswerNamed({ check, project, onChange }: { check: UnitCheck; project?: Project; onChange?: (check: UnitCheck) => void }) {
  const { w } = useT();
  const outcome = required(unitSentences(check).outcome, 'an outcome');
  required(check.unitRecords?.orderLine, 'the order line of the unit');

  const right = check.outcome === 'right_unit_right_place';
  const decide = useDecide({
    check,
    about: 'answer',
    mainWord: WORDS.confirm,
    otherWord: right ? UNIT_WORDS.notRight : WORDS.falseAlarm,
    ...(onChange ? { onChange } : {}),
  });
  return (
    <UnitSheet
      check={check}
      title={w(outcome)}
      className={right ? 's7-right' : 's7-elsewhere'}
      head={<AnswerHead words={w(outcome)} kind={right ? 'right' : 'elsewhere'} {...(right ? {} : { pen: 'last' as const })} stamp={decide.stamp} />}
      drawing={<UnitDrawing check={check} {...(project ? { project } : {})} />}
      keys={decide.keys}
    >
      {right ? (
        <>
          <PlateCompare check={check} />
          <PlannedRows rows={rowsOf(check)} />
        </>
      ) : (
        <>
          <PlannedRows rows={rowsOf(check)} />
          <PlateCompare check={check} />
        </>
      )}
      {decide.below}
    </UnitSheet>
  );
}
