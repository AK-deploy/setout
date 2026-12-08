import { useRef, useState } from 'react';
import type { CheckRun } from '../../../../shared/api';
import { api } from '../../lib/api';

/**
 * The two decisions and Undo of one check. Each calls the product and shows what the server answers, the check as it
 * now holds it, through `onRun`; nothing is changed before that. While one call is out, another does nothing. A failure
 * is kept in `failure` for the screen to show (the buttons stay, so pressing again is the retry).
 */
export function useDecide(run: CheckRun, onRun: (run: CheckRun) => void) {
  const [busy, setBusy] = useState<number | undefined>();
  const [failure, setFailure] = useState<unknown>();
  const out = useRef(false);

  const act = (n: number, call: () => Promise<CheckRun>) => {
    if (out.current) return;
    out.current = true;
    setBusy(n);
    setFailure(undefined);
    call()
      .then(onRun)
      .catch(setFailure)
      .finally(() => {
        out.current = false;
        setBusy(undefined);
      });
  };

  return {
    busy,
    failure,
    confirm: (n: number) => act(n, () => api.decide(run.id, n, 'confirmed')),
    falseAlarm: (n: number) => act(n, () => api.decide(run.id, n, 'dismissed')),
    undo: (n: number) => act(n, () => api.undoDecision(run.id, n)),
  };
}
