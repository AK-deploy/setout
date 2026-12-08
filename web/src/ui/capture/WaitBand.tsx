import { useEffect, useState } from 'react';
import { useT } from '../../lib/i18n';
import { Button, FootBand } from '../kit';
import { CAP, tell, waitRange, type T } from './words';
import './capture.css';

/** Whole seconds since `startedAt` (a clock time in ms), refreshed twice a second. */
export function useElapsed(startedAt: number): number {
  const [seconds, setSeconds] = useState(() => Math.floor((Date.now() - startedAt) / 1000));
  useEffect(() => {
    const tick = () => setSeconds(Math.floor((Date.now() - startedAt) / 1000));
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [startedAt]);
  return seconds;
}

/**
 * What the check is doing. With the number of elements sent, that and the second look; with none (an uploaded photo: the
 * server chooses the elements, so the browser has no count to state), the second look alone.
 */
export function waitWhat(marks: number | undefined, t: T): string {
  const second = tell(t, CAP.waitSecond);
  return marks === undefined ? second : `${tell(t, CAP.waitWhat, { n: marks })} ${second}`;
}

/**
 * The lines of the wait: what is being done, the seconds since the check was sent, and what checks have taken. The progress line
 * has no value: the product does not know how far a check is.
 */
export function WaitLines(props: { what: string; startedAt: number; times?: readonly number[] }) {
  const { what, startedAt, times } = props;
  const { t } = useT();
  const s = useElapsed(startedAt);
  const span = waitRange(times);
  const range = span ? tell(t, CAP.range, { a: span.a, b: span.b }) : tell(t, CAP.oneMeasured);
  return (
    <>
      <p className="cap-wait" role="status">
        {what}
      </p>
      <p className="cap-time">
        <b role="timer">{tell(t, CAP.seconds, { s })}</b>
        <span>{range}</span>
      </p>
      <div className="cap-prog" role="progressbar" aria-label={tell(t, CAP.running)}>
        <i />
      </div>
    </>
  );
}

/**
 * The foot band while a check is out: the lines of the wait and the way out. With `band` false it is the ordinary sticky foot
 * band of a scrolling page; otherwise it has the fixed height of the camera page.
 */
export function WaitBand(props: { what: string; startedAt: number; times?: readonly number[]; onStop: () => void; band?: boolean }) {
  const { what, startedAt, times, onStop, band } = props;
  const { t } = useT();
  return (
    <FootBand
      className={band === false ? undefined : 'cap-band'}
      main={
        <Button kind="alt" onClick={onStop}>
          {tell(t, CAP.stopWaiting)}
        </Button>
      }
    >
      <WaitLines what={what} startedAt={startedAt} {...(times ? { times } : {})} />
    </FootBand>
  );
}
