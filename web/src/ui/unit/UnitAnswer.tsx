import { recordWords } from '../../../../shared/records';
import type { UnitCheck } from '../../../../shared/unit/types';
import { UNIT_WORDS, tableNotice, unitSentences } from '../../../../shared/unit/words';
import { WORDS } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { paths, withQuery } from '../../lib/router';
import { Answer, Button, Notice } from '../kit';
import { Decide } from './Decide';
import { BasisLines, Chars, PlateCrop, UnitShell } from './parts';
import { answerProposal, dropOff, isOpen } from './state';

/** The fact a screen cannot be written without: when the record lacks it the page stops and says which one, and nothing stands in for it. */
function required<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`The unit check does not hold ${what}, so its screen cannot be drawn.`);
  return value;
}

/**
 * The two answers that name a unit, one component: right unit in the right place, and right model planned elsewhere.
 * The answer and its sentence, the plate, the serial read set over the serial of the order line cell by cell, the one
 * proposal waiting for a person, how it was made, and the two buttons that decide the proposal. Every sentence comes from
 * `unitSentences`; the table holds the characters as the plate and the record hold them.
 */
export function UnitAnswer({ check, onChange }: { check: UnitCheck; onChange: (check: UnitCheck) => void }) {
  const { w } = useT();
  const s = unitSentences(check);
  const outcome = required(s.outcome, 'an outcome');
  const sentence = required(s.sentence, 'the sentence after the outcome');
  const line = required(check.unitRecords?.orderLine, 'the order line of the unit');

  // The serial, set over the order line's serial; when the plate or the line has none, the model is the row.
  const serial = check.plate.serial?.text;
  const recordSerial = line.row.serial;
  const byModel = serial === undefined || recordSerial === undefined;
  const read = byModel ? required(check.plate.model?.text, 'the model read from the plate') : serial;
  const recordText = byModel ? required(line.row.model, 'the model of the order line') : recordSerial;

  const answer = answerProposal(check);
  const proposal = answer ? s.proposals.find((p) => p.kind === answer.kind) : undefined;
  const drop = dropOff(check);
  const submittal = check.submittalApproved === false ? required(check.unitRecords?.submittal, 'the submittal') : undefined;

  const mainWord = WORDS.confirm;
  const otherWord = check.outcome === 'right_unit_right_place' ? UNIT_WORDS.notRight : WORDS.falseAlarm;
  const foot = answer ? <Decide check={check} about="answer" mainWord={mainWord} otherWord={otherWord} onChange={onChange} /> : undefined;

  return (
    <UnitShell check={check} {...(foot ? { foot } : {})}>
      <Answer rest={w(sentence)}>{w(outcome)}</Answer>
      <PlateCrop check={check} alt={w(UNIT_WORDS.plate)} />
      <div className="gut">
        <table className="tbl un-t un-b">
          <colgroup>
            <col />
            <col />
          </colgroup>
          <tbody>
            <tr>
              <th scope="row">{w(byModel ? UNIT_WORDS.modelRead : UNIT_WORDS.serialRead)}</th>
              <td>
                <Chars text={read} boxed />
              </td>
            </tr>
            <tr>
              <th scope="row">
                {w(UNIT_WORDS.orderLine)}
                <span className="q">{w(recordWords.orderLine(line))}</span>
              </th>
              <td>
                <Chars text={recordText} boxed />
              </td>
            </tr>
            {submittal ? (
              <tr>
                <th scope="row">{w(UNIT_WORDS.submittal)}</th>
                <td>{w(recordWords.submittal(submittal))}</td>
              </tr>
            ) : null}
          </tbody>
        </table>
        {proposal ? (
          <p className="un-b un-strong">
            {proposal.lines.map((l, i) => (
              <span key={i}>
                {i > 0 ? ' ' : null}
                {w(l)}
              </span>
            ))}
          </p>
        ) : null}
        {s.needed ? <p className="un-b">{w(s.needed)}</p> : null}
        <BasisLines check={check} />
        {drop && isOpen(drop) ? (
          <Button kind="paper" className="un-b" to={withQuery(paths.unit(check.id), { show: 'dropoff' })}>
            {w(UNIT_WORDS.dropoffHead)}
          </Button>
        ) : null}
        {check.sample ? (
          <Notice className="un-b">
            <span lang="en">{tableNotice}</span>
          </Notice>
        ) : null}
      </div>
    </UnitShell>
  );
}
