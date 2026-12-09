import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { WORDS, type Pair } from '../../../../shared/words';
import { clock } from '../../../../shared/unit/words';
import type { UnitCheck } from '../../../../shared/unit/types';
import { useT } from '../../lib/i18n';
import { Button, FailureState, FootBand, QuietLine, TextButton } from '../kit';
import { SendUnit } from './SendUnit';
import { answerProposal, canSend, decidedWord, dropOff } from './state';
import { unitApi, type DecisionAbout } from './unitApi';

/**
 * The foot band of a unit screen: two buttons that decide the proposal, or, once it is decided, the word of the
 * button that was pressed with its time and Undo. The screen changes only when the server has answered (`onChange`
 * gets the check as it now stands). A failure takes the band's place and changes nothing; its Try again shows the band again.
 * A check with no proposal to decide has no band. Once a person confirmed, the main button is Send on WhatsApp: it opens
 * the text of the check in the page's flow (`SendUnit`, under the basis lines) and Undo stays as the text button. A
 * dismissed proposal offers no text.
 */
export function Decide(props: { check: UnitCheck; about: DecisionAbout; mainWord: Pair; otherWord: Pair; onChange: (check: UnitCheck) => void }) {
  const { check, about, mainWord, otherWord, onChange } = props;
  const { w } = useT();
  const [failure, setFailure] = useState<unknown>();
  const out = useRef(false);
  const [sending, setSending] = useState<Element | undefined>();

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
    const undo = (
      <TextButton
        onClick={() => {
          setSending(undefined);
          act(() => unitApi.undo(check.id, about));
        }}
      >
        {w(WORDS.undo)}
      </TextButton>
    );
    const offered = canSend(check, about === 'answer' ? 'check' : 'proposal');
    // The text opens at the end of the page's own column, under the basis lines, and the band keeps only Undo.
    const host = offered && sending !== undefined && sending.isConnected ? sending : undefined;
    return (
      <>
        <FootBand
          {...(offered && host === undefined ? { other: undo, main: <Button onClick={() => setSending(document.querySelector('.un-page') ?? undefined)}>{w(WORDS.sendWhatsApp)}</Button> } : { main: undo })}
          {...(host === undefined ? { after: w(WORDS.nothingSent) } : {})}
        >
          <QuietLine className="foot-ask" items={[w(word), clock(proposal.decision.at)]} />
        </FootBand>
        {host
          ? createPortal(
              <div className="gut un-b">
                <SendUnit check={check} {...(about === 'drop_off_not_free' ? { proposal } : {})} />
              </div>,
              host,
            )
          : null}
      </>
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
