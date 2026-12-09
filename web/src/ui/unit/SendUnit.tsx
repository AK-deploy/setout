import { useEffect, useRef, useState } from 'react';
import { unitCheckMessage, proposalMessage } from '../../../../shared/messages';
import type { Proposal, UnitCheck } from '../../../../shared/unit/types';
import { WORDS } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { Button, Message, copyText, whatsappLink } from '../kit';
import { canSend } from './state';

/**
 * The text of a unit check, or of its 'drop-off not free' proposal when `proposal` is passed, ready to send by
 * WhatsApp or to copy. The text is written by sending's functions in the language of the screen; this part only shows
 * it. Pressing a button opens WhatsApp (a link a person follows) or copies; nothing is sent, posted or stored here.
 * `canSend` decides whether a text is offered at all; where it says no, nothing is drawn.
 */
export function SendUnit({ check, proposal }: { check: UnitCheck; proposal?: Proposal }) {
  const { lang, w, t } = useT();
  const [copied, setCopied] = useState(false);
  const here = useRef<HTMLDivElement>(null);

  // Opened below the fold, it is brought into view once.
  useEffect(() => {
    here.current?.scrollIntoView?.({ block: 'nearest' });
  }, []);

  if (!canSend(check, proposal ? 'proposal' : 'check')) return null;
  const text = proposal ? proposalMessage(check, proposal, lang) : unitCheckMessage(check, lang);
  return (
    <div ref={here}>
      <Message lang={lang}>{text}</Message>
      <div className="un-btns">
        <Button href={whatsappLink(text)} target="_blank">
          {w(WORDS.sendWhatsApp)}
        </Button>
        <Button kind="paper" onClick={async () => setCopied(await copyText(text))}>
          {copied ? t('Copied', 'कॉपी हो गया') : w(WORDS.copy)}
        </Button>
      </div>
      <p className="un-q">{w(WORDS.nothingSent)}</p>
    </div>
  );
}
