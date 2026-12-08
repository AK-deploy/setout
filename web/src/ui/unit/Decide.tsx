import { useRef, useState } from 'react';
import { WORDS, type Pair } from '../../../../shared/words';
import { clock } from '../../../../shared/unit/words';
import type { UnitCheck } from '../../../../shared/unit/types';
import { useT } from '../../lib/i18n';
import { Button, FailureState, FootBand, QuietLine, TextButton } from '../kit';
import { decidedWord, answerProposal, dropOff } from './state';
import { unitApi, type DecisionAbout } from './unitApi';

/**
 * The foot band of a unit screen: two buttons that decide the proposal, or, once it is decided, the word of the
 * button that was pressed with its time and Undo. The screen changes only when the server has answered (`onChange`
 * gets the check as it now stands). A failure takes the band's place and changes nothing; its Try again shows the band again.
 * A check with no proposal to decide has no band.
 */
export function Decide(props: { check: UnitCheck; about: DecisionAbout; mainWord: Pair; otherWord: Pair; onChange: (check: UnitCheck) => void }) {
  const { check, about, mainWord, otherWord, onChange } = props;
  const { w } = useT();
  const [failure, setFailure] = useState<unknown>();
  const out = useRef(false);

  const proposal = about === 'answer' ? answerProposal(check) : dropOff(check);
  if (proposal === undefined) return null;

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

  const after = (
    <>
      <span>{w(WORDS.eitherUndone)}</span> <span>{w(WORDS.nothingSent)}</span>
    </>
  );

  if (proposal.decision) {
    const word = decidedWord(proposal, { main: mainWord, other: otherWord });
    if (word === undefined) return null;
    return (
      <FootBand
        main={<TextButton onClick={() => act(() => unitApi.undo(check.id, about))}>{w(WORDS.undo)}</TextButton>}
        after={w(WORDS.nothingSent)}
      >
        <QuietLine className="foot-ask" items={[w(word), clock(proposal.decision.at)]} />
      </FootBand>
    );
  }

  return (
    <FootBand
      layout="side"
      other={
        <Button kind="alt" onClick={() => act(() => unitApi.decide(check.id, 'dismissed', about))}>
          {w(otherWord)}
        </Button>
      }
      main={<Button onClick={() => act(() => unitApi.decide(check.id, 'confirmed', about))}>{w(mainWord)}</Button>}
      after={after}
    />
  );
}
