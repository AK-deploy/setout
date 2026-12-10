import type { ReactNode } from 'react';
import { WORDS } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { Button, FootBand, TextButton, cx } from '../kit';
import { ScopeLine } from './Scope';
import { CAP, tell } from './words';
import './capture.css';

import type { Lock } from './session';
export type { Lock } from './session';

/**
 * The control band of the live camera, with no camera in it: the state word, the one line under it, the scope line with
 * Change, and the check button. Every figure is a prop the live session supplies; one that is not known is not shown.
 */
export function LiveBand(props: {
  lock: Lock;
  distanceM?: number;
  holdLeftS?: number;
  wrongCode?: boolean;
  sheetId: string;
  scopeText: string;
  options: boolean;
  onOptions: (open: boolean) => void;
  pickers: ReactNode;
  onCheck: () => void;
  onStop: () => void;
}) {
  const { lock, distanceM, holdLeftS, wrongCode, sheetId, scopeText, options, onOptions, pickers, onCheck, onStop } = props;
  const { t, w } = useT();

  if (options) {
    return (
      <FootBand className="cap-band" main={<Button onClick={() => onOptions(false)}>{tell(t, CAP.done)}</Button>}>
        {pickers}
      </FootBand>
    );
  }

  const word =
    lock === 'searching' ? tell(t, CAP.search) : lock === 'locked' ? tell(t, CAP.locked) : lock === 'held' ? tell(t, CAP.held, { s: Math.round(holdLeftS ?? 0) }) : tell(t, CAP.lost);

  let sub = '';
  if (lock === 'locked' && distanceM !== undefined) sub = w(WORDS.limitCode, { m: distanceM.toFixed(1) });
  else if (lock === 'held') sub = tell(t, CAP.turn);
  else if ((lock === 'searching' || lock === 'lost') && wrongCode) sub = tell(t, CAP.wrongCode, { id: sheetId });

  const ready = lock === 'locked' || lock === 'held';
  const button = ready ? (
    <Button onClick={onCheck}>{w(WORDS.check)}</Button>
  ) : (
    <Button kind="alt" blocked sub={tell(t, CAP.lockFirst)}>
      {w(WORDS.check)}
    </Button>
  );

  return (
    <FootBand className="cap-band" main={button}>
      <div className="cap-top">
        <h1 className={cx('cap-word', lock === 'locked' && 'cap-word--big')} role="status" data-lock={lock}>
          {word}
        </h1>
        <TextButton className="cap-link" onClick={onStop}>
          {tell(t, CAP.stop)}
        </TextButton>
      </div>
      <p className="cap-sub">{sub}</p>
      {ready ? <ScopeLine text={scopeText} open={false} onToggle={() => onOptions(true)} /> : null}
    </FootBand>
  );
}
