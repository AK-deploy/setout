import { Component, type ReactNode } from 'react';
import { OfflineState, ServerState, StatePage } from './State';

/** A page's code that could not be fetched (a lost connection or a new build), as the browser words it. */
const CHUNK = /dynamically imported module|Importing a module script failed/i;

interface BoundaryState {
  fault?: 'offline' | 'server';
  error?: unknown;
}

/**
 * Catches only the fetch of a page's code. That is a state of the service, shown as no connection or no server with
 * a button that loads the page again. Any other fault is a fault of the page: it is thrown again, not dressed up.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, BoundaryState> {
  override state: BoundaryState = {};

  static getDerivedStateFromError(error: unknown): BoundaryState {
    const message = error instanceof Error ? error.message : String(error);
    if (!CHUNK.test(message)) return { error };
    return { error, fault: typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'server' };
  }

  override render() {
    const { fault, error } = this.state;
    if (fault) {
      const retry = () => location.reload();
      return <StatePage>{fault === 'offline' ? <OfflineState onRetry={retry} /> : <ServerState onRetry={retry} />}</StatePage>;
    }
    if ('error' in this.state) throw error;
    return this.props.children;
  }
}
