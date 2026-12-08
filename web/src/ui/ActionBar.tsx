import { type MouseEvent, type ReactNode, useEffect, useId, useRef } from 'react';
import { Link } from '../lib/router';

/**
 * The one primary action of a screen (docs/DESIGN.md 4.12). On a phone it is fixed to the bottom: card ground, 2 px
 * ink top border, 8 px 16 px padding plus the safe-area inset, one 56 px full-width button. On a laptop it is an
 * ordinary block in the flow. While it is mounted the page gets `padding-bottom: var(--bar-h)` (the real height of
 * the bar, reason line included), and `scroll-padding-bottom` on the page keeps a focused element out from behind it.
 *
 * A disabled action is never `disabled`: it carries aria-disabled so it still takes focus, the click does nothing,
 * and the reason is a visible line linked with aria-describedby.
 */
export function ActionBar({
  label,
  onClick,
  to,
  disabled = false,
  reason,
  children,
}: {
  label: ReactNode;
  onClick?: () => void;
  /** Make the action a link instead of a button. */
  to?: string;
  disabled?: boolean;
  /** Why the action cannot be used now. Shown whenever `disabled` is set. */
  reason?: ReactNode;
  /** Extra content above the button inside the bar, such as a one-line summary. */
  children?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reasonId = useId();
  const showReason = disabled && reason;

  useEffect(() => {
    const bar = ref.current;
    if (!bar) return undefined;
    const root = document.documentElement;
    const phone = window.matchMedia('(max-width: 640px)');
    const sync = () => {
      if (phone.matches) {
        root.classList.add('has-action-bar');
        root.style.setProperty('--bar-h', `${bar.offsetHeight}px`);
      } else {
        root.classList.remove('has-action-bar');
        root.style.removeProperty('--bar-h');
      }
    };
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(bar);
    phone.addEventListener('change', sync);
    return () => {
      observer.disconnect();
      phone.removeEventListener('change', sync);
      root.classList.remove('has-action-bar');
      root.style.removeProperty('--bar-h');
    };
  }, []);

  const press = (e: MouseEvent) => {
    if (disabled) {
      e.preventDefault();
      return;
    }
    onClick?.();
  };

  return (
    <div className="action-bar" ref={ref}>
      {children}
      {to && !disabled ? (
        <Link className="btn big" to={to}>
          {label}
        </Link>
      ) : (
        <button type="button" className="btn big" aria-disabled={disabled || undefined} aria-describedby={showReason ? reasonId : undefined} onClick={press}>
          {label}
        </button>
      )}
      {showReason ? (
        <p className="action-reason" id={reasonId}>
          {reason}
        </p>
      ) : null}
    </div>
  );
}
