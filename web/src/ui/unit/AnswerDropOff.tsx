import { useEffect, useRef, useState } from 'react';
import { fill, type Pair } from '../../../../shared/words';
import type { Project } from '../../../../shared/types';
import type { Proposal, UnitCheck } from '../../../../shared/unit/types';
import { UNIT_WORDS, unitSentences, type ProposalSentences } from '../../../../shared/unit/words';
import { useT } from '../../lib/i18n';
import { useProject } from '../../lib/project';
import { FailureState, Key, LoadingState, NotFoundState, StatePage } from '../kit';
import { AnswerHead } from './AnswerHead';
import { PlannedRows } from './PlannedRows';
import { dropOff, dropOffView, retakePath, type DropOffView } from './state';
import { unitApi } from './unitApi';
import { UnitDrawing, UnitSheet } from './UnitSheet';
import { useDecide } from './useDecide';
import { dropOffRowsOf } from './rows';

type Held = Extract<DropOffView, { proposal: Proposal }>;

/** What one asked-for record is: not asked yet, loading, loaded, or failed. A new key starts again; `retry` asks again after a failure. */
function useLoad<T>(key: string | undefined, load: () => Promise<T>): { value?: T; failure?: unknown; retry: () => void } {
  const [state, setState] = useState<{ key: string; value?: T; failure?: unknown }>();
  const [turn, setTurn] = useState(0);
  const loader = useRef(load);
  loader.current = load;
  useEffect(() => {
    if (key === undefined) return undefined;
    let alive = true;
    loader
      .current()
      .then((value) => alive && setState({ key, value }))
      .catch((failure: unknown) => alive && setState({ key, failure }));
    return () => {
      alive = false;
    };
  }, [key, turn]);
  const mine = key !== undefined && state?.key === key ? state : undefined;
  return { ...(mine?.value !== undefined ? { value: mine.value } : {}), ...(mine?.failure !== undefined ? { failure: mine.failure } : {}), retry: () => setTurn((v) => v + 1) };
}

/** The fact a screen cannot be written without: when the record lacks it the page stops and says which one, and nothing stands in for it. */
function required<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`The unit check does not hold ${what}, so its drop-off screen cannot be drawn.`);
  return value;
}

/** The sentences of the 'drop-off not free' proposal of a check: the head, the line, the proposal, as `unitSentences` writes them. */
function sentencesOf(holder: UnitCheck): ProposalSentences {
  const said = unitSentences(holder).proposals.find((p) => p.kind === 'drop_off_not_free');
  return required(said, 'the sentences of its drop-off proposal');
}

/** The pair with its variables filled, in both languages. */
const filled = (pair: Pair, vars: Record<string, string>): Pair => ({ en: fill(pair.en, vars), hi: fill(pair.hi, vars) });

/**
 * `/unit/:id?show=dropoff`: the proposal 'drop-off not free' of one check, on the sheet of a unit answer. A check whose
 * proposal only points at an earlier one (`sameAs`) shows that earlier check's proposal, with no keys. A withdrawn
 * proposal shows the check that withdrew it, in words, and one key. A check with no such proposal is 'not found'.
 */
export function DropOffPage({ check, onChange }: { check: UnitCheck; onChange: (check: UnitCheck) => void }) {
  const own = dropOff(check);
  const pointer = own?.sameAs;
  const first = useLoad(pointer, () => unitApi.get(pointer as string));
  const holderSoFar = pointer === undefined ? check : first.value;
  const proposalSoFar = holderSoFar ? dropOff(holderSoFar) : undefined;
  const withdrawnBy = proposalSoFar?.withdrawn?.by;
  const later = useLoad(withdrawnBy, () => unitApi.get(withdrawnBy as string));
  const view = dropOffView(check, first.value, later.value);
  const loaded = useProject(holderSoFar?.projectId ?? check.projectId);

  if (view === undefined) {
    return (
      <StatePage>
        <NotFoundState />
      </StatePage>
    );
  }
  if (first.failure !== undefined) {
    return (
      <StatePage>
        <FailureState failure={first.failure} onRetry={first.retry} />
      </StatePage>
    );
  }
  if (later.failure !== undefined) {
    return (
      <StatePage>
        <FailureState failure={later.failure} onRetry={later.retry} />
      </StatePage>
    );
  }
  const holder = pointer === undefined ? check : first.value;
  if (view.state === 'unloaded' || holder === undefined || (withdrawnBy !== undefined && later.value === undefined)) {
    return (
      <StatePage>
        <LoadingState />
      </StatePage>
    );
  }
  // A decision is made on the check that holds the proposal; a repeat has no keys, so only the check itself is ever decided here.
  return <AnswerDropOff holder={holder} view={view} {...(later.value ? { later: later.value } : {})} {...(loaded.state === 'ready' ? { project: loaded.project } : {})} onChange={onChange} />;
}

/** The proposal on the sheet of a unit answer: the head in red pen, the pad drawing, four rows, and the keys; once withdrawn, reason lines and one key. */
export function AnswerDropOff(props: { holder: UnitCheck; view: Held; later?: UnitCheck; project?: Project; onChange?: (check: UnitCheck) => void }) {
  const { holder, view, later, project, onChange } = props;
  const { w } = useT();
  const withdrawn = view.state === 'withdrawn';
  const decide = useDecide({
    check: holder,
    about: 'drop_off_not_free',
    mainWord: UNIT_WORDS.approve,
    otherWord: UNIT_WORDS.dismiss,
    ...(view.state === 'waiting' || view.state === 'decided' ? (onChange ? { onChange } : {}) : {}),
  });
  const lines = sentencesOf(holder).lines;
  const stands = view.standsAt !== undefined ? filled(UNIT_WORDS.nowStands, { u: required(view.proposal.standingUnit, 'the unit that stood on the pad'), p: view.standsAt }) : undefined;
  const retake = retakePath(holder);
  return (
    <UnitSheet
      check={holder}
      title={w(UNIT_WORDS.dropoffHead)}
      className="s7-dropoff"
      head={<AnswerHead words={w(UNIT_WORDS.dropoffHead)} {...(withdrawn ? {} : { pen: 'all' as const })} stamp={decide.stamp} />}
      drawing={<UnitDrawing check={withdrawn ? required(later, 'the check that withdrew the proposal') : holder} {...(project ? { project } : {})} />}
      keys={
        withdrawn
          ? retake
            ? (
                <Key kind="ink" pictogram="camera" to={retake}>
                  {w(UNIT_WORDS.checkAUnit)}
                </Key>
              )
            : undefined
          : decide.keys
      }
    >
      {withdrawn ? (
        <>
          {lines.map((line, i) => (
            <p key={i} className="u-why">
              {w(line)}
            </p>
          ))}
          {stands ? <p className="u-why">{w(stands)}</p> : null}
        </>
      ) : null}
      <PlannedRows rows={dropOffRowsOf(holder, view.proposal)} />
      {decide.below}
    </UnitSheet>
  );
}
