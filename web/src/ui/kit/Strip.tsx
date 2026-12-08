import type { MouseEvent } from 'react';
import { WORDS } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { Link } from '../../lib/router';

/**
 * The strip of numbers that need a person, worst first. A plain left click calls `onPick` when given (and the
 * default is prevented); otherwise the router goes to `to(n)`.
 */
export function Strip(props: { items: readonly { n: number; cannot?: boolean }[]; current?: number; to?: (n: number) => string; onPick?: (n: number) => void; label?: string }) {
  const { items, current, to, onPick, label } = props;
  const { w } = useT();
  const pick = (n: number) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (!onPick || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onPick(n);
  };
  return (
    <nav className="strip" aria-label={label ?? w(WORDS.stripAria)}>
      {items.map(({ n, cannot }) => {
        const common = { 'aria-current': n === current ? ('true' as const) : undefined, 'data-cannot': cannot ? '' : undefined };
        return to ? (
          <Link key={n} to={to(n)} onClick={pick(n)} {...common}>
            <span>{n}</span>
          </Link>
        ) : (
          <a key={n} href="#" onClick={pick(n)} {...common}>
            <span>{n}</span>
          </a>
        );
      })}
    </nav>
  );
}
