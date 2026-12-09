import { type ReactNode, useState } from 'react';
import type { UnitCheck } from '../../../../shared/unit/types';
import { UNIT_WORDS, idHi, sideAnswer, unitSentences } from '../../../../shared/unit/words';
import { WORDS, fill, type Pair } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { Answer, Button, FootBand } from '../kit';
import { Chars, PlannedList, PlateCrop, ScenePicture, UnitShell } from './parts';
import { SendUnit } from './SendUnit';
import { canSend, nearestRows, retakePath, showsPlate } from './state';

/** The fact a screen cannot be written without: when the record lacks it the page stops and says which one, and nothing stands in for it. */
function required<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`The unit check does not hold ${what}, so its screen cannot be drawn.`);
  return value;
}

/** The part that was still answered: the place in one line, and what is planned at the pad when the records say. */
function PlaceStated({ check }: { check: UnitCheck }) {
  const { w } = useT();
  const s = unitSentences(check);
  return (
    <>
      {s.placeLine ? <p className="un-b">{w(s.placeLine)}</p> : null}
      {s.plannedList.length > 0 ? (
        <>
          <p className="un-q un-b">{w(UNIT_WORDS.plannedHere)}</p>
          <PlannedList check={check} />
        </>
      ) : null}
    </>
  );
}

/**
 * The plate could not be read. What was read so far, the one sentence that says why, that nothing was matched, the
 * one next step, and the place, which was still answered. A hidden part is one dashed cell, whatever its length:
 * the product does not know how many characters are covered. When no plate was found the record holds nothing that
 * was read and no crop: there is then no table, and the picture is the photograph with the aim mark, which is what
 * the next step ("Aim the centre mark at the plate") is about.
 */
export function CannotRead({ check }: { check: UnitCheck }) {
  const { w } = useT();
  const s = unitSentences(check);
  const outcome = required(s.outcome, 'an outcome');
  const reason = required(s.reason, 'the reason the plate cannot be read');
  const nextStep = required(s.nextStep, 'the next step');
  // Absent when no plate was found: nothing was read, so no row is drawn.
  const read = check.plate.readSoFar;
  const retake = retakePath(check);
  const tail = check.plate.hidden === 'first' ? 'before' : 'after';

  const foot = retake ? <FootBand main={<Button to={retake}>{w(UNIT_WORDS.retake)}</Button>} /> : undefined;
  return (
    <UnitShell check={check} {...(foot ? { foot } : {})}>
      <Answer rest={w(reason)}>{w(outcome)}</Answer>
      {showsPlate(check) ? <PlateCrop check={check} alt={w(UNIT_WORDS.plate)} /> : <ScenePicture check={check} alt={w(UNIT_WORDS.unitCheck)} />}
      <div className="gut">
        {read !== undefined && (read.model !== undefined || read.serial !== undefined) ? (
          <table className="tbl un-t un-b" data-status="cannot_read">
            <colgroup>
              <col />
              <col />
            </colgroup>
            <tbody>
              {read.model !== undefined ? (
                <tr>
                  <th scope="row">{w(UNIT_WORDS.modelRead)}</th>
                  <td>
                    <Chars text={read.model} boxed />
                  </td>
                </tr>
              ) : null}
              {read.serial !== undefined ? (
                <tr>
                  <th scope="row">{w(UNIT_WORDS.serialRead)}</th>
                  <td>
                    <Chars text={read.serial} boxed tail={tail} />
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        ) : null}
        <p className="un-b un-strong">{w(UNIT_WORDS.nothingMatched)}</p>
        <p className="un-b run">{w(nextStep)}</p>
        <PlaceStated check={check} />
      </div>
    </UnitShell>
  );
}

/**
 * The plate was read and no order line holds it. The model and the serial as read, the nearest lines with the one
 * character where each differs, and the place. The foot band has one button, Tell procurement: it opens the text of the
 * check (the outcome, the sentence, the nearest lines) under the page, to send on WhatsApp or to copy. Nothing is sent
 * until the person sends it.
 */
export function NoOrder({ check }: { check: UnitCheck }) {
  const { lang, w } = useT();
  const s = unitSentences(check);
  const outcome = required(s.outcome, 'an outcome');
  const model = check.plate.model?.text;
  const serial = check.plate.serial?.text;
  const near = nearestRows(check);
  const [telling, setTelling] = useState(false);
  const foot = canSend(check, 'check') ? (
    <FootBand main={<Button onClick={() => setTelling(true)}>{w(UNIT_WORDS.tellProcurement)}</Button>} {...(telling ? {} : { after: w(WORDS.nothingSent) })} />
  ) : undefined;
  return (
    <UnitShell check={check} {...(foot ? { foot } : {})}>
      <Answer rest={w(UNIT_WORDS.noLine)}>{w(outcome)}</Answer>
      <PlateCrop check={check} alt={w(UNIT_WORDS.plate)} />
      <div className="gut">
        {model !== undefined || serial !== undefined ? (
          <table className="tbl un-t un-b">
            <colgroup>
              <col />
              <col />
            </colgroup>
            <tbody>
              {model !== undefined ? (
                <tr>
                  <th scope="row">{w(UNIT_WORDS.modelRead)}</th>
                  <td>
                    <Chars text={model} />
                  </td>
                </tr>
              ) : null}
              {serial !== undefined ? (
                <tr>
                  <th scope="row">{w(UNIT_WORDS.serialRead)}</th>
                  <td>
                    <Chars text={serial} />
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        ) : null}
        {near.length > 0 ? (
          <>
            <p className="q un-b">{w(UNIT_WORDS.nearestHead)}</p>
            <table className="tbl un-t">
              <colgroup>
                <col />
                <col />
              </colgroup>
              <tbody>
                {near.map((row) => (
                  <NearRows key={row.id} id={lang === 'hi' ? idHi(row.id) : row.id} text={row.text} diffAt={row.diffAt} why={w(row.why)} />
                ))}
              </tbody>
            </table>
          </>
        ) : null}
        <PlaceStated check={check} />
      </div>
      {telling ? (
        <div className="gut un-b">
          <SendUnit check={check} />
        </div>
      ) : null}
    </UnitShell>
  );
}

/** One nearest line: its id and its text with the differing character marked, then the sentence across both columns. */
function NearRows({ id, text, diffAt, why }: { id: string; text: string; diffAt: number; why: string }) {
  return (
    <>
      <tr>
        <th scope="row">{id}</th>
        <td>
          <Chars text={text} diffAt={diffAt} />
        </td>
      </tr>
      <tr className="note">
        <td colSpan={2}>{why}</td>
      </tr>
    </>
  );
}

/**
 * The model did not answer, or there is none. The word, the reason (the no-model sentence, or the provider's own
 * sentence in English as it was given), the photograph with the planned outlines, and the place, which needs no
 * model. Checking again is offered only when it can help: not with no model connected, not when the budget is reached.
 */
export function NotAssessed({ check }: { check: UnitCheck }) {
  const { w } = useT();
  const s = unitSentences(check);
  const said = required(s.notAssessed, 'the not-assessed sentences');
  const reason = said.why ? said.why.englishOnly ? <span lang="en">{w(said.why)}</span> : w(said.why) : undefined;
  const again = check.plate.reason === 'no_model' || check.plate.reason === 'budget_reached' ? undefined : retakePath(check);
  const foot = again ? <FootBand main={<Button to={again}>{w(WORDS.checkAgain)}</Button>} /> : undefined;
  return (
    <UnitShell check={check} {...(foot ? { foot } : {})}>
      <Answer {...(reason ? { rest: reason } : {})}>{w(said.lead)}</Answer>
      <ScenePicture check={check} alt={w(UNIT_WORDS.unitCheck)} />
      <div className="gut">
        <PlaceStated check={check} />
      </div>
    </UnitShell>
  );
}

/** The planned pad of a candidate, 'Planned: pad P-3', in both languages. */
function plannedPad(pad: string): Pair {
  return { en: fill(UNIT_WORDS.plannedPad.en, { p: pad }), hi: fill(UNIT_WORDS.plannedPad.hi, { p: pad }) };
}

/**
 * The two answers the records cannot carry as one of the five: the model is on an order line but nothing tells units
 * apart, or the unit is on an order but has no planned pad. The sentence is English only, as it was written; it says so.
 */
export function SideAnswer({ check }: { check: UnitCheck }) {
  const { w } = useT();
  const side = required(sideAnswer(check), 'a side answer');
  const placeLine = unitSentences(check).placeLine;
  const head: ReactNode = <span lang="en">{side.en}</span>;
  return (
    <UnitShell check={check}>
      <Answer>{head}</Answer>
      <PlateCrop check={check} alt={w(UNIT_WORDS.plate)} />
      <div className="gut">
        {check.outcome === 'model_only' && check.candidates.length > 0 ? (
          <table className="tbl un-t un-b">
            <colgroup>
              <col />
              <col />
            </colgroup>
            <tbody>
              {check.candidates.map((c) => (
                <tr key={c.tag}>
                  <th scope="row">{c.tag}</th>
                  <td>{c.plannedPad !== undefined ? w(plannedPad(c.plannedPad)) : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
        {placeLine ? <p className="un-b">{w(placeLine)}</p> : null}
      </div>
    </UnitShell>
  );
}
