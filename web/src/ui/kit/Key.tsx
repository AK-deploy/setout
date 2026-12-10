import type { ReactNode } from 'react';
import { Link } from '../../lib/router';
import { cx } from './cx';
import { Pictogram, type PictogramName } from './Pictogram';

/**
 * The one control that acts: paper with a 2.5 px ink edge, or inked (SPEC section 2, Parts). Pressed, ink and
 * paper swap in one step (press.ts and system.css; no transition). Disabled, it is hatched.
 *
 * Foot band actions: a foot band with one key leads with a pictogram; a band with two keys has words only on
 * both (the start's band is the one exception); the main key is `kind="ink"` and is the LAST child of the title
 * block's action row, so it stands on the right. A key's words are one to three (SPEC 6.3). `size="tool"` is the
 * 48 px key inside a sheet (Erase); `size="sq"` is a 48 px square that holds a pictogram alone and then needs
 * `aria-label`.
 *
 * With `to` it is the router's link, with `href` an anchor, else a real button. `disabled` keeps the key
 * focusable (aria-disabled, never the `disabled` attribute) and a press does nothing but call `onBlocked`.
 * The old `Button` (kinds main, alt, paper) stands beside this one until the old kit is removed (F-25).
 */
export type KeyKind = 'paper' | 'ink';

export function Key(props: {
  kind?: KeyKind;
  size?: 'tool' | 'sq';
  pictogram?: PictogramName;
  to?: string;
  href?: string;
  target?: string;
  onClick?: () => void;
  type?: 'button' | 'submit';
  disabled?: boolean;
  /** The id of the element that says why a hatched key cannot run, or what it leads to. */
  describedBy?: string;
  /** Called on a press while the key is disabled: the page takes the person to the first thing that is missing. */
  onBlocked?: () => void;
  lang?: string;
  className?: string;
  'aria-label'?: string;
  after?: ReactNode;
  children?: ReactNode;
}) {
  const { kind = 'paper', size, pictogram, to, href, target, onClick, type, disabled, describedBy, onBlocked, lang, className, after, children } = props;
  const label = props['aria-label'];
  const cls = cx('key', kind === 'ink' && 'key--ink', size === 'tool' && 'key--tool', size === 'sq' && 'key--sq', className);
  const hasWords = children !== undefined && children !== null;
  const click = onClick ? () => onClick() : undefined;

  if (disabled) {
    // The hatch leaves paper only under the key's own span, so a pictogram stands inside that span with the words.
    const body = pictogram ? (
      <span className="kw">
        <Pictogram name={pictogram} />
        {children}
      </span>
    ) : hasWords ? (
      <span>{children}</span>
    ) : null;
    return (
      <button
        type="button"
        className={cls}
        aria-disabled="true"
        aria-label={label}
        aria-describedby={describedBy}
        lang={lang}
        onClick={(e) => {
          e.preventDefault();
          onBlocked?.();
        }}
      >
        {body}
        {after}
      </button>
    );
  }

  const body = (
    <>
      {pictogram ? <Pictogram name={pictogram} /> : null}
      {hasWords ? <span>{children}</span> : null}
      {after}
    </>
  );
  if (to !== undefined) {
    return (
      <Link to={to} className={cls} aria-label={label} aria-describedby={describedBy} lang={lang} onClick={click}>
        {body}
      </Link>
    );
  }
  if (href !== undefined) {
    return (
      <a
        href={href}
        target={target}
        rel={target === '_blank' ? 'noopener' : undefined}
        className={cls}
        aria-label={label}
        aria-describedby={describedBy}
        lang={lang}
        onClick={click}
      >
        {body}
      </a>
    );
  }
  return (
    <button type={type ?? 'button'} className={cls} aria-label={label} aria-describedby={describedBy} lang={lang} onClick={click}>
      {body}
    </button>
  );
}
