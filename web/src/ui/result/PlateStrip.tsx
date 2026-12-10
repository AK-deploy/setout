import './marks.css';
import { Fragment, useLayoutEffect, useRef, useState } from 'react';
import { isDeviation, type Finding, type FindingStatus } from '../../../../shared/findings';
import type { Lang } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { Link } from '../../lib/router';
import { cx } from '../kit';
import { findingNames } from './model';
import { findingsLabel, plateName } from './sheet-words';

/** The kind of a finding's plate: solid red for a deviation, a broken red edge for Cannot judge, an ink edge for everything else. */
export function plateKind(f: Pick<Finding, 'status'>): 'nb' | 'cj' | 'ok' {
  return isDeviation(f.status) ? 'nb' : f.status === 'cannot_judge' ? 'cj' : 'ok';
}

export interface StripItem {
  n: number;
  kind: 'nb' | 'cj' | 'ok';
  /** what a screen reader hears: '19, Column B3, second floor, not built' */
  name: string;
}

/** The strip's items from the findings that need a person, in their order. */
export function stripItems(need: readonly Finding[], lang: Lang, statusText: (status: FindingStatus) => string): StripItem[] {
  return need.map((f) => {
    const { what, where } = findingNames(f, lang);
    return { n: f.n, kind: plateKind(f), name: plateName(f.n, what, where, statusText(f.status), lang) };
  });
}

/**
 * Where the row scrolls to so that the open plate stands about the middle and the row starts on a whole plate. `items` are the
 * row's children as laid out; `gap` marks the rule between two groups.
 */
export function stripScroll(items: readonly { left: number; width: number; gap: boolean }[], current: number, clientWidth: number): number {
  const cur = items[current];
  if (!cur) return 0;
  const want = cur.left - (clientWidth - cur.width) / 2;
  const first = items.find((it) => !it.gap && it.left >= want - 1);
  return first ? Math.max(0, first.left - 8) : Math.max(0, want);
}

export function PlateStrip(props: {
  items: readonly StripItem[];
  /** the open finding's number, when it is one of the items */
  current?: number;
  to: (n: number) => string;
  label?: string;
}) {
  const { items, current, to, label } = props;
  const { t } = useT();
  const [end, setEnd] = useState(false);
  const list = useRef<HTMLOListElement>(null);

  useLayoutEffect(() => {
    const ol = list.current;
    if (!ol) return;
    let alive = true;
    const mark = () => setEnd(ol.scrollLeft + ol.clientWidth >= ol.scrollWidth - 2);
    const place = () => {
      const lis = [...ol.children] as HTMLElement[];
      const at = lis.findIndex((li) => li.querySelector('[aria-current]') !== null);
      if (at >= 0) {
        ol.scrollLeft = stripScroll(
          lis.map((li) => ({ left: li.offsetLeft, width: li.offsetWidth, gap: li.classList.contains('gap') })),
          at,
          ol.clientWidth,
        );
      }
      mark();
    };
    place();
    ol.addEventListener('scroll', mark);
    window.addEventListener('resize', place);
    void document.fonts?.ready.then(() => {
      if (alive) place();
    });
    return () => {
      alive = false;
      ol.removeEventListener('scroll', mark);
      window.removeEventListener('resize', place);
    };
  }, [current, items.length]);

  return (
    <nav className={cx('strip', end && 'is-end')} aria-label={label ?? findingsLabel(t)}>
      <ol ref={list}>
        {items.map((it, i) => (
          <Fragment key={it.n}>
            {i > 0 && items[i - 1]!.kind !== it.kind ? <li className="gap" aria-hidden="true" /> : null}
            <li>
              <Link
                className={cx('plate', `plate--${it.kind}`, it.n === current && 'plate--l is-cur')}
                to={to(it.n)}
                aria-label={it.name}
                {...(it.n === current ? { 'aria-current': 'true' as const } : {})}
              >
                {it.n}
              </Link>
            </li>
          </Fragment>
        ))}
      </ol>
      <svg className="brk" viewBox="0 0 16 56" aria-hidden="true" focusable="false">
        <path d="M8 0V16L2 22L14 32L2 42L8 48V56" />
      </svg>
    </nav>
  );
}
