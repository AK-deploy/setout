import type { ReactNode } from 'react';
import { cx } from './cx';

/** A grid bubble as an HTML part (a bubble inside a drawing is an SVG circle of the draw workstream). */
export function Bubble(props: { className?: string; children: ReactNode }) {
  return <span className={cx('bub', props.className)}>{props.children}</span>;
}
