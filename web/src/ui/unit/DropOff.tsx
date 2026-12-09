import { useEffect, useRef, useState } from 'react';
import { dayMonth, recordWords } from '../../../../shared/records';
import { WORDS, fill, plain, type Pair } from '../../../../shared/words';
import type { Proposal, UnitCheck } from '../../../../shared/unit/types';
import { UNIT_WORDS, clock, unitSentences, type ProposalSentences } from '../../../../shared/unit/words';
import { useT } from '../../lib/i18n';
import { Answer, Button, FailureState, FootBand, Header, LoadingState, Message, NotFoundState, QuietLine, StatePage, TextButton, WidePage, useFrame } from '../kit';
import { BasisLines, ScenePicture, UnitShell } from './parts';
import { canSend, decidedWord, dropOff, dropOffView, retakePath, type DropOffRow, type DropOffView } from './state';
import { Decide } from './Decide';
import { SendUnit } from './SendUnit';
import { unitApi, type UnitToolResult } from './unitApi';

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
 * `/unit/:id?show=dropoff`: the proposal 'drop-off not free' of one check. The phone and the wide frame show the same
 * four states. A check whose proposal only points at an earlier one (`sameAs`) shows that earlier check's proposal, with
 * no buttons. A withdrawn proposal shows the photo that withdrew it, in words, and no buttons. A check with no such
 * proposal is 'not found'.
 */
export function DropOffPage({ check, onChange }: { check: UnitCheck; onChange: (check: UnitCheck) => void }) {
  const frame = useFrame();
  const own = dropOff(check);
  const pointer = own?.sameAs;
  const first = useLoad(pointer, () => unitApi.get(pointer as string));
  const holderSoFar = pointer === undefined ? check : first.value;
  const proposalSoFar = holderSoFar ? dropOff(holderSoFar) : undefined;
  const withdrawnBy = proposalSoFar?.withdrawn?.by;
  const later = useLoad(withdrawnBy, () => unitApi.get(withdrawnBy as string));
  const view = dropOffView(check, first.value, later.value);
  const holderId = view?.holder;
  const handoffKey =
    frame === 'wide' && view !== undefined && view.state !== 'unloaded'
      ? `${holderId}|${view.proposal.decision?.verdict ?? ''}|${view.proposal.withdrawn?.at ?? ''}`
      : undefined;
  const handoff = useLoad(handoffKey, () => unitApi.toolResult(holderId as string));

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
  // A decision is made on the check that holds the proposal; a repeat has no buttons, so only the check itself is ever decided here.
  return frame === 'wide' ? (
    <DropOffWide holder={holder} view={view} later={later.value} handoff={handoff} onChange={onChange} />
  ) : view.state === 'withdrawn' ? (
    <DropOffWithdrawn holder={holder} view={view} later={required(later.value, 'the check that withdrew the proposal')} />
  ) : (
    <DropOffPhone holder={holder} view={view} onChange={onChange} />
  );
}

/** The decided word of a proposal with its time, for the quiet line that follows a decision. */
function decidedItems(proposal: Proposal, w: (pair: Pair) => string): string[] {
  const decision = proposal.decision;
  if (decision === undefined) return [];
  const word = decidedWord(proposal, { main: UNIT_WORDS.approve, other: UNIT_WORDS.dismiss });
  return word === undefined ? [] : [w(word), clock(decision.at)];
}

/** The proposal waiting for a person: the sentence, the picture with the pad ringed, the proposal, how it was decided, and the two buttons. */
export function DropOffPhone({ holder, view, onChange }: { holder: UnitCheck; view: Held; onChange: (check: UnitCheck) => void }) {
  const { w } = useT();
  const s = sentencesOf(holder);
  const [line, proposal] = s.lines;
  const standing = required(view.proposal.standingUnit, 'the unit that stands on the pad');
  // Approve and Dismiss belong to the first check's own page: a repeat shows its proposal and no buttons.
  const foot = view.state === 'repeat' ? undefined : <Decide check={holder} about="drop_off_not_free" mainWord={UNIT_WORDS.approve} otherWord={UNIT_WORDS.dismiss} onChange={onChange} />;
  return (
    <UnitShell check={holder} title={w(UNIT_WORDS.dropoffHead)} {...(foot ? { foot } : {})}>
      <Answer rest={w(required(line, 'its line'))}>{w(UNIT_WORDS.dropoffHead)}</Answer>
      <ScenePicture check={holder} ring={standing} alt={w(UNIT_WORDS.unitCheck)} />
      <div className="gut">
        <p className="un-b un-strong">{w(required(proposal, 'its proposal sentence'))}</p>
        {view.state === 'repeat' && view.proposal.decision ? <QuietLine className="un-b" items={decidedItems(view.proposal, w)} /> : null}
        <p className="un-q un-b">{w(UNIT_WORDS.decidedInCode)}</p>
        <BasisLines check={holder} />
      </div>
    </UnitShell>
  );
}

/** The proposal after it was withdrawn: when, the photo that withdrew it, that nothing was sent, and the one next step. */
export function DropOffWithdrawn({ holder, view, later }: { holder: UnitCheck; view: Held; later: UnitCheck }) {
  const { w } = useT();
  const [head, notSent] = sentencesOf(holder).lines;
  const stands = view.standsAt !== undefined ? filled(UNIT_WORDS.nowStands, { u: required(view.proposal.standingUnit, 'the unit that stood on the pad'), p: view.standsAt }) : undefined;
  const retake = retakePath(holder);
  const foot = retake ? <FootBand main={<Button to={retake}>{w(UNIT_WORDS.checkAUnit)}</Button>} /> : undefined;
  const decided = decidedItems(view.proposal, w);
  return (
    <UnitShell check={holder} title={w(UNIT_WORDS.dropoffHead)} {...(foot ? { foot } : {})}>
      <Answer>{w(required(head, 'the withdrawn sentence'))}</Answer>
      <ScenePicture check={later} alt={w(UNIT_WORDS.unitCheck)} />
      <div className="gut">
        <p className="un-b">{w(required(notSent, 'the sentence that it was not sent'))}</p>
        {stands ? <p className="un-b">{w(stands)}</p> : null}
        {decided.length > 0 ? <QuietLine className="un-b" items={decided} /> : null}
        <p className="un-q un-b">{w(UNIT_WORDS.decidedInCode)}</p>
      </div>
    </UnitShell>
  );
}

/** One row of the wide table: its name, then its cells; a lone cell takes the two columns. */
function Row({ row }: { row: DropOffRow }) {
  const { w } = useT();
  return (
    <tr>
      <th scope="row">{w(row.head)}</th>
      {row.cells.map((cell, i) => (
        <td key={i} {...(row.cells.length === 1 ? { colSpan: 2 } : {})}>
          {w(cell)}
        </td>
      ))}
    </tr>
  );
}

/**
 * The two buttons of the wide frame, or, once decided, the decided word with its time and Undo. Once approved, Send on
 * WhatsApp opens the text of the proposal under them; a dismissed proposal offers none. A failure takes their place and
 * changes nothing.
 */
function WideAct({ holder, proposal, onChange }: { holder: UnitCheck; proposal: Proposal; onChange: (check: UnitCheck) => void }) {
  const { w } = useT();
  const [failure, setFailure] = useState<unknown>();
  const [sending, setSending] = useState(false);
  const out = useRef(false);
  const act = (call: () => Promise<UnitCheck>) => {
    if (out.current) return;
    out.current = true;
    setFailure(undefined);
    call()
      .then(onChange)
      .catch(setFailure)
      .finally(() => {
        out.current = false;
      });
  };
  if (failure !== undefined) return <FailureState failure={failure} onRetry={() => setFailure(undefined)} />;
  if (proposal.decision) {
    const offered = canSend(holder, 'proposal');
    return (
      <>
        <QuietLine items={decidedItems(proposal, w)} />
        {offered && !sending ? <Button onClick={() => setSending(true)}>{w(WORDS.sendWhatsApp)}</Button> : null}
        <TextButton
          onClick={() => {
            setSending(false);
            act(() => unitApi.undo(holder.id, 'drop_off_not_free'));
          }}
        >
          {w(WORDS.undo)}
        </TextButton>
        {offered && sending ? <SendUnit check={holder} proposal={proposal} /> : <p className="un-q">{w(WORDS.nothingSent)}</p>}
      </>
    );
  }
  return (
    <>
      <div className="un-btns">
        <Button onClick={() => act(() => unitApi.decide(holder.id, 'confirmed', 'drop_off_not_free'))}>{w(UNIT_WORDS.approve)}</Button>
        <Button kind="paper" onClick={() => act(() => unitApi.decide(holder.id, 'dismissed', 'drop_off_not_free'))}>
          {w(UNIT_WORDS.dismiss)}
        </Button>
      </div>
      <p className="un-q">
        <span>{w(WORDS.eitherUndone)}</span> <span>{w(WORDS.nothingSent)}</span>
      </p>
    </>
  );
}

/** What an agent receives for this proposal: the hand-off of the tool's own answer, as plain text with no frame. */
function HandoffText({ load, holderId }: { load: { value?: UnitToolResult; failure?: unknown; retry: () => void }; holderId: string }) {
  const { w } = useT();
  if (load.failure !== undefined) return <FailureState failure={load.failure} onRetry={load.retry} />;
  if (load.value === undefined) return <LoadingState />;
  const handoff = load.value.handoffs.find((h) => h.proposal.kind === 'drop_off_not_free');
  if (handoff === undefined) throw new Error(`The tool's answer for check ${holderId} holds no drop-off hand-off, so what an agent receives cannot be shown.`);
  return (
    <div className="un-json">
      <Message to={w(UNIT_WORDS.agentReceives)} lang="en">
        {JSON.stringify(handoff, null, 2)}
      </Message>
    </div>
  );
}

/**
 * The booking row of the wide table: 'Dropoff Location: pad P-1, Level 3. Booked 12 Dec.' The pad is the one the unit stands
 * on, and its level is the level the photo was placed on; a check that was not placed on that pad has no level to say.
 */
function bookingCell(holder: UnitCheck, proposal: Proposal): Pair {
  const pad = required(proposal.pad, 'its pad');
  const day = required(proposal.bookedDate, 'the booked day');
  const at = holder.place.status === 'placed' ? holder.place.pad : undefined;
  if (at === undefined || at.id !== pad) throw new Error(`The unit check ${holder.id} was not placed on pad ${pad}, so the level of the drop-off location cannot be said.`);
  const where = recordWords.dropoff({ pad, level: at.level });
  return { en: `${where.en}. Booked ${dayMonth(day, 'en')}.`, hi: `${where.hi}। ${dayMonth(day, 'hi')} को बुक।` };
}

/** The wide frame: the picture left with the pad ringed, and right the sentence, the two record rows, the proposal, the buttons and what an agent receives. */
export function DropOffWide(props: {
  holder: UnitCheck;
  view: Held;
  later: UnitCheck | undefined;
  handoff: { value?: UnitToolResult; failure?: unknown; retry: () => void };
  onChange: (check: UnitCheck) => void;
}) {
  const { holder, view, later, handoff, onChange } = props;
  const { lang, w } = useT();
  const s = sentencesOf(holder);
  const withdrawn = view.state === 'withdrawn';
  const standing = required(view.proposal.standingUnit, 'the unit that stands on the pad');
  const [first, second] = s.lines;
  const room = lang === 'hi' ? (holder.place.roomHi ?? holder.place.room) : holder.place.room;
  const stands = view.standsAt !== undefined ? filled(UNIT_WORDS.nowStands, { u: standing, p: view.standsAt }) : undefined;
  const picture = withdrawn ? (
    <ScenePicture check={required(later, 'the check that withdrew the proposal')} maxH={360} alt={w(UNIT_WORDS.unitCheck)} />
  ) : (
    <ScenePicture check={holder} ring={standing} maxH={360} alt={w(UNIT_WORDS.unitCheck)} />
  );
  const act = withdrawn ? undefined : view.state === 'repeat' ? undefined : <WideAct holder={holder} proposal={view.proposal} onChange={onChange} />;
  // The booking row says the delivery's drop-off in the buyer's label, then the booked day.
  const booking = bookingCell(holder, view.proposal);
  const decided = withdrawn || view.state === 'repeat' ? decidedItems(view.proposal, w) : [];
  return (
    <WidePage title={w(UNIT_WORDS.dropoffHead)} pic={picture}>
      <Header project={plain(holder.projectName)} place={room ?? w(UNIT_WORDS.unitCheck)} />
      {withdrawn ? <Answer>{w(required(first, 'the withdrawn sentence'))}</Answer> : <Answer rest={w(required(first, 'its line'))}>{w(UNIT_WORDS.dropoffHead)}</Answer>}
      <div className="gut">
        <table className="tbl un-t un-b">
          <colgroup>
            <col />
            <col />
            <col />
          </colgroup>
          <tbody>
            <Row row={{ head: view.rows[0].head, cells: [booking] }} />
            <Row row={view.rows[1]} />
          </tbody>
        </table>
        {withdrawn ? (
          <>
            <p className="un-b run">{w(required(second, 'the sentence that it was not sent'))}</p>
            {stands ? <p className="un-b">{w(stands)}</p> : null}
          </>
        ) : (
          <p className="un-b un-strong run">{w(required(second, 'its proposal sentence'))}</p>
        )}
        {decided.length > 0 ? <QuietLine className="un-b" items={decided} /> : null}
        <p className="un-q un-b">{w(UNIT_WORDS.decidedInCode)}</p>
      </div>
      {act ? <div className="wide-act un-act">{act}</div> : null}
      <div className="gut">
        <HandoffText load={handoff} holderId={holder.id} />
      </div>
    </WidePage>
  );
}
