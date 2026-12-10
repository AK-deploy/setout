import { createContext, type ReactNode, useContext, useEffect, useState, useSyncExternalStore } from 'react';
import { cx } from './cx';
import { HatchDefs } from './HatchDefs';
import { usePageTitle } from './Page';

/** The one query of the laptop composition: the same text as in system.css. */
export const WIDE_QUERY = '(min-width: 960px), (orientation: landscape) and (max-height: 540px)';

function subscribeWide(onChange: () => void): () => void {
  const query = window.matchMedia(WIDE_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

/**
 * True in the laptop composition. The server and the first paint of a test say false. A screen asks it only where
 * the two compositions differ in content (S6: Start camera is a paper key on a laptop), never to choose between
 * two page components.
 */
export function useWide(): boolean {
  return useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE_QUERY).matches, () => false);
}

/** True while the language block shows: no sheet starts its motion under it. App provides it (F-21); the default, false, holds for every test and for a page with no block. */
export const MotionHold = createContext(false);

/** Motion may start when the screen's first picture is in and nothing holds it. */
export function mayGo(ready: boolean, held: boolean): boolean {
  return ready && !held;
}

/**
 * True once motion may start: the fonts are in, the screen says its first picture is in, and no language block is
 * showing. Once true it stays true.
 */
export function useGo(ready = true): boolean {
  const held = useContext(MotionHold);
  const [go, setGo] = useState(false);
  useEffect(() => {
    if (!mayGo(ready, held)) return;
    let alive = true;
    const fonts = typeof document !== 'undefined' && document.fonts ? document.fonts.ready : Promise.resolve();
    void fonts.then(() => {
      if (alive) setGo(true);
    });
    return () => {
      alive = false;
    };
  }, [ready, held]);
  return go;
}

const ZONES_X = ['1', '2', '3', '4', '5', '6', '7', '8'];
const ZONES_Y = ['A', 'B', 'C', 'D', 'E', 'F'];

/**
 * The frame of every screen: one markup for the phone (the screen is the sheet) and the laptop (CSS makes a bordered
 * sheet on the board, the drawing on the left, a 420 px strip of head, panel and title block on the right, with
 * centring marks and zone numbers 1 to 8 and letters A to F). The source order is head, field, panel, foot: it is the
 * keyboard order of SPEC section 7. `foot` is a TitleBlock, which renders the `<footer class="tb">` itself.
 *
 * `className` is the screen's own class or classes ('s3', 'mx checks') and sits on the outer `.page`, so a screen's
 * sheet writes `.s3 .frame > .head { ... }` as the mocks do. `h1` is the hidden heading for a screen whose name
 * stands only in the title block (S2, S5, S8, Checks, Records, QR sheets, Settings) and is omitted where the screen
 * draws its own `h1` (one h1 per screen: SPEC 6.2). `ready` is false while the screen's first picture is loading and
 * true after (default true).
 *
 * A screen's own motion hangs under the sheet's `go` (its sheet writes `.go .x { animation: ... }`) or starts from
 * `useGo()`; nothing else may start it, and nothing but Sheet adds `go`, so no animation runs under the language
 * block. A rule that hides a part before `go` is written `.js .page:not(.go) .x { visibility: hidden; }` inside
 * `@media (prefers-reduced-motion: no-preference)`. Inside a Sheet a `.pic` is the new picture (its `img` fills the
 * box by object-fit); the old PictureFrame works only inside PhonePage and WidePage.
 */
export function Sheet(props: { title?: string; h1?: string; head?: ReactNode; field: ReactNode; panel?: ReactNode; foot?: ReactNode; className?: string; ready?: boolean }) {
  const { title, h1, head, field, panel, foot, className, ready } = props;
  usePageTitle(title);
  const go = useGo(ready ?? true);
  return (
    <div className={cx('page', className, go && 'go')}>
      <div className="frame sheet">
        <div className="zones zx" aria-hidden="true">
          {ZONES_X.map((n) => (
            <span key={n}>{n}</span>
          ))}
        </div>
        <div className="zones zy" aria-hidden="true">
          {ZONES_Y.map((n) => (
            <span key={n}>{n}</span>
          ))}
        </div>
        <i className="cm cm-t" aria-hidden="true" />
        <i className="cm cm-b" aria-hidden="true" />
        <i className="cm cm-l" aria-hidden="true" />
        <i className="cm cm-r" aria-hidden="true" />
        {h1 ? <h1 className="sr">{h1}</h1> : null}
        {head ? <header className="head">{head}</header> : null}
        <main className="field" id="main" tabIndex={-1}>
          {field}
        </main>
        {panel ? <section className="panel">{panel}</section> : null}
        {foot}
      </div>
      <HatchDefs />
    </div>
  );
}
