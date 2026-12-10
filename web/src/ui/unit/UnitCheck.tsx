import { useEffect, useState } from 'react';
import type { UnitCheck as UnitCheckRecord } from '../../../../shared/unit/types';
import type { Project } from '../../../../shared/types';
import { ApiFailure } from '../../lib/api';
import { useProject } from '../../lib/project';
import { useQuery } from '../../lib/router';
import { FailureState, LoadingState, NotFoundState, StatePage } from '../kit';
import { DropOffPage } from './AnswerDropOff';
import { AnswerNamed } from './AnswerNamed';
import { AnswerCannotRead, AnswerNoOrder, AnswerNotAssessed, AnswerSide } from './AnswerNoMatch';
import { AnswerCannotPlace, AnswerPad, AnswerReading } from './AnswerPlace';
import { UnitRecord } from './UnitRecord';
import { screenOf } from './state';
import { unitApi } from './unitApi';

/** The page asks again this often while the plate is being read. The server settles a read that hangs, so the asking ends. */
const ASK_AGAIN_MS = 1000;

/**
 * `/unit/:id`: one unit check. The place is shown as soon as it is known and the plate part when it arrives; while the
 * plate is being read the page asks again every second and shows the place only, never a provisional answer. When the
 * plate part is final it stops asking. `?show=dropoff` is the proposal 'drop-off not free' of the check; `?show=record` is its Record sheet. One markup
 * serves the phone and the laptop.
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
  return show === 'dropoff' ? <DropOffPage check={check} onChange={setCheck} /> : <UnitLoaded check={check} onChange={setCheck} record={show === 'record'} />;
}

/** The check's project is loaded for the pad drawing; the answer is the stored check's whether or not the project can be loaded. */
function UnitLoaded({ check, onChange, record }: { check: UnitCheckRecord; onChange: (check: UnitCheckRecord) => void; record: boolean }) {
  const loaded = useProject(check.projectId);
  if (loaded.state === 'loading') {
    return (
      <StatePage>
        <LoadingState />
      </StatePage>
    );
  }
  const project = loaded.state === 'ready' ? loaded.project : undefined;
  return record ? <UnitRecord check={check} {...(project ? { project } : {})} /> : <UnitScreen check={check} {...(project ? { project } : {})} onChange={onChange} />;
}

/** The screen of one stored check: the body is the screen its state names; each sheet sets the tab's title. */
export function UnitScreen({ check, project, onChange }: { check: UnitCheckRecord; project?: Project; onChange: (check: UnitCheckRecord) => void }) {
  const p = project ? { project } : {};
  switch (screenOf(check)) {
    case 'reading':
      return <AnswerReading check={check} {...p} />;
    case 'right':
    case 'elsewhere':
      return <AnswerNamed check={check} {...p} onChange={onChange} />;
    case 'noOrder':
      return <AnswerNoOrder check={check} {...p} />;
    case 'cannotRead':
      return <AnswerCannotRead check={check} {...p} />;
    case 'notAssessed':
      return <AnswerNotAssessed check={check} {...p} />;
    case 'side':
      return <AnswerSide check={check} {...p} />;
    case 'cannotPlace':
      return <AnswerCannotPlace check={check} {...p} />;
    case 'pad':
      return <AnswerPad check={check} {...p} />;
  }
}

