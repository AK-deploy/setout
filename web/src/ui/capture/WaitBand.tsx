import { useT } from '../../lib/i18n';
import { WaitString } from '../draw/WaitString';
import { Key } from '../kit';
import { useExpectedCheckMs } from './hooks';
import { SITE } from './site-words';
import { tell, type T } from './words';
import './wait-band.css';

/** What a screen reader hears while a check is out: 'Checking'. The count of elements is no longer said. */
export function waitWhat(_marks: number | undefined, t: T): string {
  return tell(t, SITE.checking);
}

/**
 * The foot of the camera and photo pages while a check is out (M13): a title block whose top rule carries the wait's string
 * and whose action row holds one key, Stop. No sentence, no second, no bar that runs for ever.
 */
export function WaitBand(props: {
  /** the status words for a screen reader (waitWhat) */
  what: string;
  /** given by the pages of today; not read: the string runs from when the band appears */
  startedAt: number;
  /** given by the pages of today; not read: the expected length is asked from the list of checks */
  times?: readonly number[];
  onStop: () => void;
  /** given by the camera page of today; not read */
  band?: boolean;
  /** the expected length of this check in ms; absent, useExpectedCheckMs() */
  expectedMs?: number;
  /** the answer is in: the rest of the string inks in 240 ms */
  done?: boolean;
  onClosed?: () => void;
}) {
  const { what, onStop, done, onClosed } = props;
  const { t } = useT();
  const own = useExpectedCheckMs();
  const ms = props.expectedMs ?? own;
  return (
    <footer className="tb wait-tb">
      <div className="wait-rule" role="status">
        <span className="sr">{what}</span>
        <WaitString expectedMs={ms} {...(done ? { done: true } : {})} {...(onClosed ? { onClosed } : {})} />
      </div>
      <div className="tb-act">
        <Key onClick={onStop}>{tell(t, SITE.stop)}</Key>
      </div>
    </footer>
  );
}
