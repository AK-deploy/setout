import { useEffect, useState } from 'react';
import { TWO_PHOTO_PLACE } from '../../../../shared/place/carry';
import { placeWords } from '../../../../shared/place/words';
import type { UnitCheck as UnitCheckRecord } from '../../../../shared/unit/types';
import { UNIT_WORDS, unitSentences } from '../../../../shared/unit/words';
import { plain, type Pair } from '../../../../shared/words';
import { ApiFailure } from '../../lib/api';
import { useT } from '../../lib/i18n';
import { useQuery } from '../../lib/router';
import { Answer, FailureState, Header, LoadingState, NotFoundState, StatePage, WidePage, useFrame, usePageTitle, type Frame } from '../kit';
import { PlannedList, ScenePicture, UnitShell } from './parts';
import { DropOffPage } from './DropOff';
import { screenOf } from './state';
import { UnitAnswer } from './UnitAnswer';
import { CannotRead, NoOrder, NotAssessed, SideAnswer } from './UnitNoMatch';
import { CannotPlace, PadPlanned } from './UnitPlace';
import { UnitRoom } from './UnitRoom';
import { unitApi } from './unitApi';

/** The page asks again this often while the plate is being read. The server settles a read that hangs, so the asking ends. */
const ASK_AGAIN_MS = 1000;

/**
 * `/unit/:id`: one unit check. The place is shown as soon as it is known and the plate part when it arrives; while the
 * plate is being read the page asks again every second and shows the place only, never a provisional answer. When the
 * plate part is final it stops asking. `?show=dropoff` is the proposal 'drop-off not free' of the check. On the wide frame,
 * with no `show`, the screen is the room view (`UnitRoom`), except while the plate is being read.
 */
export function UnitCheck({ id }: { id: string }) {
  const [check, setCheck] = useState<UnitCheckRecord>();
  const [failure, setFailure] = useState<unknown>();
  const [turn, setTurn] = useState(0);
  const reading = check?.plate.status === 'reading';
  const show = useQuery().get('show');

  // The first load, and a load again after a failure.
  useEffect(() => {
    let alive = true;
    setFailure(undefined);
    unitApi
      .get(id)
      .then((c) => alive && setCheck(c))
      .catch((e: unknown) => alive && setFailure(e));
    return () => {
      alive = false;
    };
  }, [id, turn]);

  // While the plate is being read: ask again after a second, until the plate part is final.
  useEffect(() => {
    if (!reading) return undefined;
    let alive = true;
    const timer = setTimeout(() => {
      unitApi
        .get(id)
        .then((c) => alive && setCheck(c))
        .catch((e: unknown) => alive && setFailure(e));
    }, ASK_AGAIN_MS);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [id, reading, check]);

  if (failure !== undefined) {
    return (
      <StatePage>{failure instanceof ApiFailure && failure.status === 404 ? <NotFoundState /> : <FailureState failure={failure} onRetry={() => setTurn((v) => v + 1)} />}</StatePage>
    );
  }
  if (!check) {
    return (
      <StatePage>
        <LoadingState />
      </StatePage>
    );
  }
  return show === 'dropoff' ? <DropOffPage check={check} onChange={setCheck} /> : <UnitScreen check={check} onChange={setCheck} />;
}

/** The screen of one stored check: the page title is the outcome word, the body is the screen its state names. */
export function UnitScreen({ check, onChange }: { check: UnitCheckRecord; onChange: (check: UnitCheckRecord) => void }) {
  const { w } = useT();
  const frame = useFrame();
  const screen = screenOf(check);
  const sentences = unitSentences(check);
  usePageTitle(sentences.outcome ? w(sentences.outcome) : w(UNIT_WORDS.unitCheck));

  if (frame === 'wide' && screen !== 'reading') return <UnitRoom check={check} />;

  switch (screen) {
    case 'reading':
      return <Reading check={check} frame={frame} />;
    case 'right':
    case 'elsewhere':
      return <UnitAnswer check={check} onChange={onChange} />;
    case 'noOrder':
      return <NoOrder check={check} />;
    case 'cannotRead':
      return <CannotRead check={check} />;
    case 'notAssessed':
      return <NotAssessed check={check} />;
    case 'side':
      return <SideAnswer check={check} />;
    case 'cannotPlace':
      return <CannotPlace check={check} />;
    case 'pad':
      return <PadPlanned check={check} />;
  }
}

/** The place as soon as it is known, then the plate part under its word. No foot band, no outcome. On the wide frame the same, on WidePage. */
export function Reading({ check, frame }: { check: UnitCheckRecord; frame: Frame }) {
  const { lang, w } = useT();
  const s = unitSentences(check);
  const place = placeWords(check.place, { twoPhotos: TWO_PHOTO_PLACE });
  let answer: { head: Pair; rest?: Pair };
  if (check.place.status === 'cannot_place') {
    if (!place.outcome) throw new Error('The unit check cannot be placed but holds no word for it.');
    answer = { head: place.outcome, ...(place.reason ? { rest: place.reason } : {}) };
  } else {
    if (!s.placeLine) throw new Error('The unit check is placed but holds no place sentence.');
    answer = { head: s.placeLine };
  }
  if (frame === 'wide') {
    const room = lang === 'hi' ? (check.place.roomHi ?? check.place.room) : check.place.room;
    return (
      <WidePage pic={<ScenePicture check={check} alt={w(UNIT_WORDS.unitCheck)} />}>
        <Header project={plain(check.projectName)} place={room ?? w(UNIT_WORDS.unitCheck)} />
        <Answer {...(answer.rest ? { rest: w(answer.rest) } : {})}>{w(answer.head)}</Answer>
        {s.plannedList.length > 0 ? (
          <div className="gut">
            <PlannedList check={check} />
          </div>
        ) : null}
        <LoadingState />
      </WidePage>
    );
  }
  return (
    <UnitShell check={check}>
      <Answer {...(answer.rest ? { rest: w(answer.rest) } : {})}>{w(answer.head)}</Answer>
      {s.plannedList.length > 0 ? (
        <div className="gut">
          <PlannedList check={check} />
        </div>
      ) : null}
      <ScenePicture check={check} alt={w(UNIT_WORDS.unitCheck)} />
      <LoadingState />
    </UnitShell>
  );
}
