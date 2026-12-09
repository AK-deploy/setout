import { Fragment, type ReactNode } from 'react';
import { recordWords } from '../../../../shared/records';
import { TWO_PHOTO_PLACE } from '../../../../shared/place/carry';
import { placeWords } from '../../../../shared/place/words';
import type { UnitCheck } from '../../../../shared/unit/types';
import { UNIT_WORDS, idHi, sideAnswer, unitSentences } from '../../../../shared/unit/words';
import { fill, plain, type Pair } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { Header, QuietLine, WidePage } from '../kit';
import { Chars, PlateCrop, ScenePicture } from './parts';
import { answerProposal, nearestRows, plateHalf, quietItems, screenOf, showsPlate } from './state';

/** The fact a screen cannot be written without: when the record lacks it the page stops and says which one, and nothing stands in for it. */
function required<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`The unit check does not hold ${what}, so its room view cannot be drawn.`);
  return value;
}

/** What one screen puts in the room: the word, the sentence under it, the rows beside the picture, and the lines under the pair. */
interface Room {
  /** `plate` for the crop of the plate, `scene` for the photograph with the planned pads (no plate crop to show). */
  pic: 'plate' | 'scene';
  head: ReactNode;
  /** The word as plain text, for the tab title. */
  title: string;
  place?: ReactNode;
  rows?: ReactNode;
  prop: ReactNode[];
}

function Rows({ children }: { children: ReactNode }) {
  return (
    <table className="tbl un-t">
      <colgroup>
        <col />
        <col />
      </colgroup>
      <tbody>{children}</tbody>
    </table>
  );
}

/** The two answers that name a unit: the plate set over the order line, cell by cell, and the proposal that waits. */
function unitRoom(check: UnitCheck, w: (pair: Pair) => string): Room {
  const s = unitSentences(check);
  const outcome = required(s.outcome, 'an outcome');
  const line = required(check.unitRecords?.orderLine, 'the order line of the unit');
  const serial = check.plate.serial?.text;
  const recordSerial = line.row.serial;
  const byModel = serial === undefined || recordSerial === undefined;
  const read = byModel ? required(check.plate.model?.text, 'the model read from the plate') : serial;
  const recordText = byModel ? required(line.row.model, 'the model of the order line') : recordSerial;
  const submittal = check.submittalApproved === false ? required(check.unitRecords?.submittal, 'the submittal') : undefined;
  const proposal = answerProposal(check);
  const lines = proposal ? s.proposals.find((p) => p.kind === proposal.kind)?.lines : undefined;
  return {
    pic: 'plate',
    head: w(outcome),
    title: w(outcome),
    place: w(required(s.sentence, 'the sentence after the outcome')),
    rows: (
      <Rows>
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
      </Rows>
    ),
    prop: [
      ...(s.needed ? [<span key="needed">{w(s.needed)}</span>] : []),
      ...(lines ? [<span key="proposal" className="un-strong">{lines.map((l) => w(l)).join(' ')}</span>] : []),
    ],
  };
}

/** The plate was read and no order line holds it: the model and serial as read, then the nearest lines with the one character that differs. */
function noOrderRoom(check: UnitCheck, w: (pair: Pair) => string, lang: 'en' | 'hi'): Room {
  const s = unitSentences(check);
  const outcome = required(s.outcome, 'an outcome');
  const model = check.plate.model?.text;
  const serial = check.plate.serial?.text;
  const near = nearestRows(check);
  return {
    pic: 'plate',
    head: w(outcome),
    title: w(outcome),
    place: w(UNIT_WORDS.noLine),
    rows:
      model !== undefined || serial !== undefined || near.length > 0 ? (
        <>
          {model !== undefined || serial !== undefined ? (
            <Rows>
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
            </Rows>
          ) : null}
          {near.length > 0 ? (
            <>
              <p className="q un-b">{w(UNIT_WORDS.nearestHead)}</p>
              <Rows>
                {near.map((row) => (
                  <Fragment key={row.id}>
                    <tr>
                      <th scope="row">{lang === 'hi' ? idHi(row.id) : row.id}</th>
                      <td>
                        <Chars text={row.text} diffAt={row.diffAt} />
                      </td>
                    </tr>
                    <tr className="note">
                      <td colSpan={2}>{w(row.why)}</td>
                    </tr>
                  </Fragment>
                ))}
              </Rows>
            </>
          ) : null}
        </>
      ) : undefined,
    prop: [],
  };
}

/**
 * The plate could not be read: what was read so far (a hidden part is one dashed cell), why, and the one next step.
 * When no plate was found the record holds nothing that was read and no crop: no rows, and the photograph with the aim mark.
 */
function cannotReadRoom(check: UnitCheck, w: (pair: Pair) => string): Room {
  const s = unitSentences(check);
  const outcome = required(s.outcome, 'an outcome');
  const read = check.plate.readSoFar;
  const tail = check.plate.hidden === 'first' ? 'before' : 'after';
  return {
    pic: showsPlate(check) ? 'plate' : 'scene',
    head: w(outcome),
    title: w(outcome),
    place: w(required(s.sentence, 'the reason the plate cannot be read')),
    rows:
      read !== undefined && (read.model !== undefined || read.serial !== undefined) ? (
        <Rows>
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
        </Rows>
      ) : undefined,
    prop: [<span key="next">{w(required(s.nextStep, 'the next step'))}</span>],
  };
}

/** A photo whose place cannot be stated: the word and its reason, the one next step, and the plate half as far as the plate allows. */
function cannotPlaceRoom(check: UnitCheck, w: (pair: Pair) => string): Room {
  if (check.place.status !== 'cannot_place') throw new Error('The unit check was placed, so its room view is not the one for a place that cannot be stated.');
  const words = placeWords(check.place, { twoPhotos: TWO_PHOTO_PLACE });
  const outcome = required(words.outcome, 'the outcome of a place that cannot be stated');
  const reason = required(words.reason, 'the reason the place cannot be stated');
  const nextStep = required(words.nextStep, 'the next step for the place');
  const half = plateHalf(check);
  return {
    pic: 'scene',
    head: w(outcome),
    title: w(outcome),
    place: w(reason),
    prop: [
      ...(words.margin ? [<span key="margin">{w(words.margin)}</span>] : []),
      <span key="next">{w(nextStep)}</span>,
      ...(half ? [<span key="half" {...(half.englishOnly === true ? { lang: 'en' } : {})}>{w(half)}</span>] : []),
    ],
  };
}

/** What is planned at the pad, under its heading, so it is not read as the object in the photo. */
function plannedRows(check: UnitCheck, w: (pair: Pair) => string): ReactNode {
  return (
    <>
      <p className="un-q un-b">{w(UNIT_WORDS.plannedHere)}</p>
      <Rows>
        {unitSentences(check).plannedList.map((row) => (
          <tr key={row.key}>
            <th scope="row">{w(row.label)}</th>
            <td>{w(row.value)}</td>
          </tr>
        ))}
      </Rows>
    </>
  );
}

/** The model did not answer, or there is none: the word and its reason, the place, which needs no model, and what is planned at the pad. */
function notAssessedRoom(check: UnitCheck, w: (pair: Pair) => string): Room {
  const s = unitSentences(check);
  const said = required(s.notAssessed, 'the not-assessed sentences');
  return {
    pic: 'scene',
    head: w(said.lead),
    title: w(said.lead),
    ...(said.why ? { place: said.why.englishOnly ? <span lang="en">{w(said.why)}</span> : w(said.why) } : {}),
    ...(s.plannedList.length > 0 ? { rows: plannedRows(check, w) } : {}),
    prop: s.placeLine ? [<span key="place">{w(s.placeLine)}</span>] : [],
  };
}

/** The two answers the records cannot carry as one of the five. The sentence is English only, as it was written; it says so. */
function sideRoom(check: UnitCheck, w: (pair: Pair) => string): Room {
  const side = required(sideAnswer(check), 'a side answer');
  const placeLine = unitSentences(check).placeLine;
  return {
    pic: 'plate',
    head: <span lang="en">{side.en}</span>,
    title: side.en,
    ...(placeLine ? { place: w(placeLine) } : {}),
    rows:
      check.outcome === 'model_only' && check.candidates.length > 0 ? (
        <Rows>
          {check.candidates.map((c) => (
            <tr key={c.tag}>
              <th scope="row">{c.tag}</th>
              <td>{c.plannedPad !== undefined ? w({ en: fill(UNIT_WORDS.plannedPad.en, { p: c.plannedPad }), hi: fill(UNIT_WORDS.plannedPad.hi, { p: c.plannedPad }) }) : null}</td>
            </tr>
          ))}
        </Rows>
      ) : undefined,
    prop: [],
  };
}

/** A pad that was asked about with no plate: the pad and its level, what is planned there, and that no model was called. */
function padRoom(check: UnitCheck, w: (pair: Pair) => string): Room {
  if (check.place.status === 'cannot_place') return cannotPlaceRoom(check, w);
  const words = placeWords(check.place, { twoPhotos: TWO_PHOTO_PLACE });
  const s = unitSentences(check);
  const pad = check.place.pad;
  const head: Pair = pad
    ? { en: fill(UNIT_WORDS.padHead.en, { pad: pad.id, n: pad.level }), hi: fill(UNIT_WORDS.padHead.hi, { pad: pad.id, n: pad.level }) }
    : required(words.line, 'the place sentence');
  const ended = (text: string, mark: string): string => (/[.।]$/.test(text) ? text : `${text}${mark}`);
  const quiet: Pair = {
    en: `${UNIT_WORDS.noModelCall.en} ${ended(words.basisShort.en, '.')}`,
    hi: `${UNIT_WORDS.noModelCall.hi} ${ended(words.basisShort.hi, '।')}`,
  };
  return {
    pic: 'scene',
    head: w(head),
    title: w(head),
    place: w(quiet),
    rows:
      s.plannedList.length > 0 ? (
        <Rows>
          {s.plannedList.map((row) => (
            <tr key={row.key}>
              <th scope="row">{w(row.label)}</th>
              <td>{w(row.value)}</td>
            </tr>
          ))}
        </Rows>
      ) : undefined,
    prop: [],
  };
}

function roomOf(check: UnitCheck, w: (pair: Pair) => string, lang: 'en' | 'hi'): Room {
  switch (screenOf(check)) {
    case 'reading':
      throw new Error('The plate of the unit check is still being read, so it has no room view yet.');
    case 'right':
    case 'elsewhere':
      return unitRoom(check, w);
    case 'noOrder':
      return noOrderRoom(check, w, lang);
    case 'cannotRead':
      return cannotReadRoom(check, w);
    case 'cannotPlace':
      return cannotPlaceRoom(check, w);
    case 'notAssessed':
      return notAssessedRoom(check, w);
    case 'side':
      return sideRoom(check, w);
    case 'pad':
      return padRoom(check, w);
  }
}

/**
 * The room view of a stored unit check, for a shared screen on the wide frame: the word large, the sentence, the plate
 * crop beside the rows, the proposal or the next step, and that check's own model, seconds and rupees. No decision is
 * made here: a person decides on the phone or on the proposal's own wide page.
 */
export function UnitRoom({ check }: { check: UnitCheck }) {
  const { lang, w } = useT();
  const room = roomOf(check, w, lang);
  const quiet = quietItems(check);
  const where = lang === 'hi' ? (check.place.roomHi ?? check.place.room) : check.place.room;
  const alt = w(room.pic === 'plate' ? UNIT_WORDS.plate : UNIT_WORDS.unitCheck);
  const pic = room.pic === 'plate' ? <PlateCrop check={check} alt={alt} /> : <ScenePicture check={check} maxH={360} alt={alt} />;
  return (
    <WidePage title={room.title} className="un-room" pic={pic}>
      <Header project={plain(check.projectName)} place={where ?? w(UNIT_WORDS.unitCheck)} />
      <h1 className="answer" data-outcome={check.outcome ?? check.plate.status}>
        {room.head}
      </h1>
      {room.place ? <p className="un-place">{room.place}</p> : null}
      {room.rows ? <div className="un-rows">{room.rows}</div> : null}
      {room.prop.length > 0 ? (
        <p className="un-prop">
          {room.prop}
        </p>
      ) : null}
      {quiet.length > 0 ? <QuietLine className="un-quiet" items={quiet} /> : null}
    </WidePage>
  );
}
