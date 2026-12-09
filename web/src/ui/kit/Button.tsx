import type { ReactNode } from 'react';
import { Link } from '../../lib/router';
import { cx } from './cx';

export type ButtonKind = 'main' | 'alt' | 'paper';

const CLASS: Record<ButtonKind, string> = { main: 'btn', alt: 'btn btn--alt', paper: 'btn2' };

/**
 * A button. With `to` it is the router's link, with `href` an anchor, else a real button. `blocked` keeps the
 * control focusable (aria-disabled, never `disabled`), makes the click do nothing, and always renders a button:
 * the reason goes in `sub`.
 */
export function Button(props: {
  kind?: ButtonKind;
  to?: string;
  href?: string;
  target?: string;
  onClick?: () => void;
  type?: 'button' | 'submit';
  sub?: ReactNode;
  blocked?: boolean;
  className?: string;
  'aria-label'?: string;
  children: ReactNode;
}) {
  const { kind = 'main', to, href, target, onClick, type, sub, blocked, className, children } = props;
  const label = props['aria-label'];
  const cls = cx(CLASS[kind], className);
  const body = (
    <>
      {children}
      {sub ? <small>{sub}</small> : null}
    </>
  );
  if (blocked) {
    return (
      <button type="button" className={cls} aria-disabled="true" aria-label={label} onClick={(e) => e.preventDefault()}>
        {body}
      </button>
    );
  }
  if (to !== undefined) {
    return (
      <Link to={to} className={cls} aria-label={label} onClick={onClick ? () => onClick() : undefined}>
        {body}
      </Link>
    );
  }
  if (href !== undefined) {
    return (
      <a href={href} target={target} rel={target === '_blank' ? 'noopener' : undefined} className={cls} aria-label={label} onClick={onClick ? () => onClick() : undefined}>
        {body}
      </a>
    );
  }
  return (
    <button type={type ?? 'button'} className={cls} aria-label={label} onClick={onClick ? () => onClick() : undefined}>
      {body}
    </button>
  );
}

/** A quiet text control: underlined words, 48 px to touch. */
export function TextButton(props: { to?: string; onClick?: () => void; className?: string; children: ReactNode }) {
  const { to, onClick, className, children } = props;
  const cls = cx('btn-text', className);
  if (to !== undefined) {
    return (
      <Link to={to} className={cls} onClick={onClick ? () => onClick() : undefined}>
        {children}
      </Link>
    );
  }
  return (
    <button type="button" className={cls} onClick={onClick ? () => onClick() : undefined}>
      {children}
    </button>
  );
}

/** An underlined text control at the end of a quiet line: `aria-pressed` only when `pressed` is given. */
export function TextControl(props: { pressed?: boolean; onClick?: () => void; to?: string; children: ReactNode }) {
  const { pressed, onClick, to, children } = props;
  if (to !== undefined) {
    return (
      <Link to={to} className="ctl" onClick={onClick ? () => onClick() : undefined}>
        {children}
      </Link>
    );
  }
  return (
    <button type="button" className="ctl" aria-pressed={pressed} onClick={onClick ? () => onClick() : undefined}>
      {children}
    </button>
  );
}
