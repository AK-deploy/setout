import { type ReactNode, createContext, useContext } from 'react';
import { WORDS } from '../../../../shared/words';
import { ApiFailure } from '../../lib/api';
import { useT } from '../../lib/i18n';
import { Button } from './Button';
import { Header } from './Header';
import { PhonePage } from './Page';

/** True inside a `StatePage`: the message is then the only thing on the page, and its sentence is the page's one heading. */
const WholePage = createContext(false);

/**
 * The one message pattern for every empty, failed and missing state: what happened, what to do, one button.
 * Nothing moves, nothing spins. `alert` is for a failure the person must see now; the rest is a status.
 * The sentence is an `h1` on a page that holds only the state (`StatePage`) and an `h2` inside a page that has its own
 * heading; the look is the class's, the same for both.
 */
export function StateMessage(props: { what: ReactNode; todo?: ReactNode; action?: ReactNode; alert?: boolean; busy?: boolean; lang?: string }) {
  const { what, todo, action, alert, busy, lang } = props;
  const What = useContext(WholePage) ? 'h1' : 'h2';
  return (
    <section className="state" role={alert ? 'alert' : 'status'} aria-busy={busy || undefined}>
      <What className="state-what" lang={lang}>
        {what}
      </What>
      {todo ? <p>{todo}</p> : null}
      {action}
    </section>
  );
}

/** A whole page that holds only a state: the header and the one message. */
export function StatePage(props: { project?: string; place?: string; title?: string; children: ReactNode }) {
  const { project, place, title, children } = props;
  return (
    <PhonePage title={title} header={<Header project={project} place={place} />} mainClassName="state-page">
      <WholePage.Provider value={true}>{children}</WholePage.Provider>
    </PhonePage>
  );
}

/** The one word, with no bar, no spinner and no rows. */
export function LoadingState(props: { children?: ReactNode }) {
  const { w } = useT();
  return <StateMessage busy what={props.children ?? w(WORDS.loading)} />;
}

export function NotFoundState() {
  const { w } = useT();
  return (
    <StateMessage
      what={w(WORDS.notFound)}
      todo={w(WORDS.notFoundDo)}
      action={
        <Button kind="paper" to="/">
          {w(WORDS.goToStart)}
        </Button>
      }
    />
  );
}

function TryAgain(props: { onRetry: () => void }) {
  const { w } = useT();
  return (
    <Button kind="paper" onClick={props.onRetry}>
      {w(WORDS.tryAgain)}
    </Button>
  );
}

function Offline(props: { onRetry?: () => void }) {
  const { w } = useT();
  return <StateMessage alert what={w(WORDS.offlineWhat)} todo={w(WORDS.offlineDo)} action={props.onRetry ? <TryAgain onRetry={props.onRetry} /> : null} />;
}

function Server(props: { onRetry?: () => void }) {
  const { w } = useT();
  return <StateMessage alert what={w(WORDS.serverWhat)} todo={w(WORDS.serverDo)} action={props.onRetry ? <TryAgain onRetry={props.onRetry} /> : null} />;
}

export function OfflineState(props: { onRetry: () => void }) {
  return <Offline onRetry={props.onRetry} />;
}

export function ServerState(props: { onRetry: () => void }) {
  return <Server onRetry={props.onRetry} />;
}

/**
 * A failure shown as what it is. No connection: the offline words. A 502 to 504 with no body of the server's
 * (code 'error'): the no-server words. Any other answer of the server: its own sentence, marked as English, with the
 * next step the calling screen gives. A 404 never offers "Try again": asking again will not make the thing exist. A thing that is not an ApiFailure is a fault of the page, not a state of the
 * service, and is thrown again.
 */
export function FailureState(props: { failure: unknown; onRetry?: () => void; todo?: ReactNode; action?: ReactNode }) {
  const { failure, onRetry, todo, action } = props;
  if (!(failure instanceof ApiFailure)) throw failure;
  if (failure.status === 0 || failure.code === 'offline') return <Offline onRetry={onRetry} />;
  if (failure.code === 'error' && failure.status >= 502 && failure.status <= 504) return <Server onRetry={onRetry} />;
  const retry = failure.status === 404 ? null : onRetry ? <TryAgain onRetry={onRetry} /> : null;
  return <StateMessage alert lang="en" what={failure.message} todo={todo} action={action ?? retry} />;
}
