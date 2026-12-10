import { useEffect, useRef, useState, type ReactNode, type Ref, type RefObject } from 'react';
import { useT } from '../../lib/i18n';
import { CameraStations, SightLine } from '../draw/CameraMarks';
import { WaitString } from '../draw/WaitString';
import { Key, cx } from '../kit';
import type { Two } from '../setup/two';
import { CodeTicks, type CodeTicksHandle } from './CodeTicks';
import type { Lock } from './session';
import { stationPlaces } from './ticks';
import './cam.css';

/** The sentence of each state of the view, for a screen reader: the view says nothing in words on the sheet. */
export const CAM_SAID: Record<'search' | 'found' | 'held' | 'lost' | 'first0' | 'first1' | 'first1r' | 'first2', Two> = {
  search: ["Camera view. Looking for the sheet's code.", 'कैमरा व्यू। शीट का कोड ढूँढ़ा जा रहा है।'],
  found: ['Camera view. The code is found and the drawing is laid over the view.', 'कैमरा व्यू। कोड मिल गया, ड्रॉइंग व्यू पर रखी है।'],
  held: ['Camera view. The code is out of view; its place is held for a short while. Turn, do not walk.', 'कैमरा व्यू। कोड व्यू से बाहर है; उसकी जगह कुछ देर तक याद है। घूमें, चलें नहीं।'],
  lost: ["Camera view. The code is lost. Point back at the sheet's code.", 'कैमरा व्यू। कोड छूट गया। फिर से शीट के कोड की ओर करें।'],
  first0: ['Camera view. The code is found. Look at it from station 1 on the left, then from station 2 on the right.', 'कैमरा व्यू। कोड मिल गया। इसे पहले बाईं ओर के स्टेशन 1 से, फिर दाईं ओर के स्टेशन 2 से देखें।'],
  first1: ['Camera view. The code is found. Station 1 is done; move right to station 2.', 'कैमरा व्यू। कोड मिल गया। स्टेशन 1 हो गया; दाईं ओर स्टेशन 2 पर जाएँ।'],
  first1r: ['Camera view. The code is found. Station 2 is done; move left to station 1.', 'कैमरा व्यू। कोड मिल गया। स्टेशन 2 हो गया; बाईं ओर स्टेशन 1 पर जाएँ।'],
  first2: ['Camera view. Both stations are done. The code is found and the drawing is laid over the view.', 'कैमरा व्यू। दोनों स्टेशन हो गए। कोड मिल गया, ड्रॉइंग व्यू पर रखी है।'],
};

/** Which sentence the view is named by: searching and lost always; found and held on a measured phone; on a phone not yet measured, the step of the two stations. */
export function camSaid(lock: Lock, calibrated: boolean, seen: readonly [boolean, boolean]): Two {
  if (lock === 'searching') return CAM_SAID.search;
  if (lock === 'lost') return CAM_SAID.lost;
  if (calibrated) return lock === 'locked' ? CAM_SAID.found : CAM_SAID.held;
  if (seen[0] && seen[1]) return CAM_SAID.first2;
  if (seen[0]) return CAM_SAID.first1;
  if (seen[1]) return CAM_SAID.first1r;
  return CAM_SAID.first0;
}

const asksForLess = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The dot has landed 560 ms after the code is found. */
const DOT_MS = 560;
/** The two ticked stations stand 600 ms, then leave in one step (240 ms of the leaving). */
const LEAVE_MS = 840;
/** The drawing is laid over by its wipe: 560 ms of waiting for the dot, 480 ms of wipe, and a little over. */
const LAY_MS = 1100;

/** The key inks when the dot has landed: 560 ms after the code is found (at once for a person who asked for less motion); it is hatched at once when the code is being looked for or is lost, and until both stations are seen. */
export function useKeyReady(lock: Lock, calibrated: boolean): boolean {
  const can = calibrated && (lock === 'locked' || lock === 'held');
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!can) {
      setReady(false);
      return;
    }
    const timer = setTimeout(() => setReady(true), asksForLess() ? 0 : DOT_MS);
    return () => clearTimeout(timer);
  }, [can]);
  return ready;
}

/** The one key under the view: the camera pictogram and Check; hatched until the dot has landed. */
export function CheckKey(props: { ready: boolean; onCheck: () => void }) {
  const { t } = useT();
  return (
    <Key kind={props.ready ? 'ink' : 'paper'} pictogram="camera" disabled={!props.ready} onClick={props.onCheck}>
      {t('Check', 'जाँचें')}
    </Key>
  );
}

/**
 * The camera view: the picture, the marks over it, the aim, and (first time on a phone) the two stations. It writes no
 * sentence on the sheet: the state is its marks, and its sentence is for a screen reader. It starts nothing: the page
 * gives it the camera's refs, the lock, what the session has seen, and the wait.
 */
export function CamView(props: {
  video: RefObject<HTMLVideoElement | null>;
  canvas: RefObject<HTMLCanvasElement | null>;
  stage: RefObject<HTMLDivElement | null>;
  ticks: Ref<CodeTicksHandle>;
  /** the camera is on */
  on: boolean;
  lock: Lock;
  /** this phone's camera has been measured */
  calibrated: boolean;
  /** the code has been seen from station 1, from station 2 */
  seen: readonly [boolean, boolean];
  /** where the red dot stands in the view, CSS pixels: the first-time sight line ends there */
  dot?: readonly [number, number];
  /** a check is out: the wait's string is drawn and said */
  waiting?: boolean;
  /** the still that stands in the live picture's place while a check is out */
  still?: string;
  /** more for a screen reader after the state's sentence (what stands under the aim) */
  note?: string;
  children?: ReactNode;
}) {
  const { t } = useT();
  const { video, canvas, stage, ticks, on, lock, calibrated, seen, dot, waiting, still, note, children } = props;

  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const read = () => setSize((s) => (s.width === el.clientWidth && s.height === el.clientHeight ? s : { width: el.clientWidth, height: el.clientHeight }));
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, [stage]);

  // The stations stand while the phone is not measured, and for 840 ms after it becomes measured.
  const [leaving, setLeaving] = useState(false);
  const owes = useRef(!calibrated);
  useEffect(() => {
    if (!calibrated) {
      owes.current = true;
      return;
    }
    if (!owes.current) return;
    setLeaving(true);
    const timer = setTimeout(() => {
      owes.current = false;
      setLeaving(false);
    }, LEAVE_MS);
    return () => clearTimeout(timer);
  }, [calibrated]);
  const first = !calibrated || leaving;
  const open: 0 | 1 | undefined = seen[0] ? (seen[1] ? undefined : 1) : 0;

  const laid = calibrated && !leaving && (lock === 'locked' || lock === 'held');
  const [laying, setLaying] = useState(false);
  useEffect(() => {
    if (!laid || asksForLess()) return;
    setLaying(true);
    const timer = setTimeout(() => setLaying(false), LAY_MS);
    return () => {
      clearTimeout(timer);
      setLaying(false);
    };
  }, [laid]);

  const places = stationPlaces(size.width, size.height);
  const stations =
    first && size.width > 0 ? (
      <>
        {dot && open !== undefined && lock === 'locked' ? (
          <SightLine key={open} from={places.apex[open]} to={[dot[0], dot[1]]} delayMs={seen[0] || seen[1] ? 640 : 300} />
        ) : null}
        <CameraStations seen={seen} />
      </>
    ) : null;

  const said = [t(...camSaid(lock, calibrated, seen)), note, waiting ? t('Checking', 'जाँच चल रही है') : undefined].filter(Boolean).join(' ');

  return (
    <div ref={stage} className={cx('cam', `cam--${lock}`, first && 'is-first', laid && 'is-laid', laying && 'is-laying')} hidden={!on}>
      <video ref={video} playsInline muted aria-hidden="true" />
      <canvas ref={canvas} aria-hidden="true" />
      {still ? <img className="cam-still" src={still} alt="" /> : null}
      <CodeTicks ref={ticks} lock={lock} />
      <svg className="cam-aim" viewBox="-20 -20 40 40" aria-hidden="true" focusable="false">
        <g className="aim-case">
          <circle r={9} />
          <path d="M-14 0H14M0 -14V14" />
        </g>
        <g className="aim-pen">
          <circle r={9} />
          <path d="M-14 0H14M0 -14V14" />
        </g>
      </svg>
      {stations}
      {waiting ? (
        <div className="cam-wait">
          <WaitString />
        </div>
      ) : null}
      <p className="sr" role="status">
        {said}
      </p>
      {children}
    </div>
  );
}
