import { useRef, useState, type ReactNode } from 'react';
import type { UnitCheck } from '../../../../shared/unit/types';
import { WORDS, type Pair } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { FailureState, Key, Stamp } from '../kit';
import { SendText } from './SendText';
import { answerProposal, canSend, dropOff } from './state';
import { unitApi, type DecisionAbout } from './unitApi';

/**
 * The decision of a unit answer, given to a screen as three slots: `keys` for the title block's action row, `stamp`
 * for the right end of the answer's line, `below` for what stands under the panel.
 *
 * Not decided: the other word, then the main word (inked, last). Decided: the stamp (the word of the key that was
 * pressed; 'Confirmed' for a confirmed answer), and the keys Undo and Send on WhatsApp where a text is offered, else
 * Undo alone with its pictogram. Send opens the text under the panel. The screen changes only when the server has
 * answered (`onChange` gets the check as it now stands). A failure takes the keys' place and changes nothing; its
 * Try again shows the keys again. No proposal to decide, or no `onChange` (a page that only shows): nothing.
 */
export function useDecide(props: {
  check: UnitCheck;
  about: DecisionAbout;
  mainWord: Pair;
  otherWord: Pair;
  onChange?: (check: UnitCheck) => void;
}): { keys?: ReactNode; stamp?: ReactNode; below?: ReactNode } {
  const { check, about, mainWord, otherWord, onChange } = props;
  const { w, t } = useT();
  const [failure, setFailure] = useState<unknown>();
  const [sending, setSending] = useState(false);
  const out = useRef(false);

  const proposal = about === 'answer' ? answerProposal(check) : dropOff(check);
  if (proposal === undefined || onChange === undefined) return {};

  const act = (call: () => Promise<UnitCheck>) => {
    if (out.current) return;
    out.current = true;
    setFailure(undefined);
    call()
      .then((c) => onChange(c))
      .catch(setFailure)
      .finally(() => {
        out.current = false;
      });
  };

  if (failure !== undefined) {
    return {
      below: (
        <div className="u-fail">
          <FailureState failure={failure} onRetry={() => setFailure(undefined)} />
        </div>
      ),
    };
  }

  if (!proposal.decision) {
    return {
      keys: (
        <>
          <Key onClick={() => act(() => unitApi.decide(check.id, 'dismissed', about))}>{w(otherWord)}</Key>
          <Key kind="ink" onClick={() => act(() => unitApi.decide(check.id, 'confirmed', about))}>
            {w(mainWord)}
          </Key>
        </>
      ),
    };
  }

  const confirmed = proposal.decision.verdict === 'confirmed';
  const word = confirmed && mainWord === WORDS.confirm ? t('Confirmed', 'पुष्टि हुई') : w(confirmed ? mainWord : otherWord);
  const undo = () => {
    setSending(false);
    act(() => unitApi.undo(check.id, about));
  };
  const offered = canSend(check, about === 'answer' ? 'check' : 'proposal');
  const stamp = <Stamp>{word}</Stamp>;

  if (offered && !sending) {
    return {
      stamp,
      keys: (
        <>
          <Key onClick={undo}>{w(WORDS.undo)}</Key>
          <Key kind="ink" onClick={() => setSending(true)}>
            {w(WORDS.sendWhatsApp)}
          </Key>
        </>
      ),
    };
  }
  return {
    stamp,
    keys: (
      <Key pictogram="undo" onClick={undo}>
        {w(WORDS.undo)}
      </Key>
    ),
    ...(offered ? { below: <SendText check={check} {...(about === 'drop_off_not_free' ? { proposal } : {})} /> } : {}),
  };
}
