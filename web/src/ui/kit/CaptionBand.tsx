import type { ReactNode } from 'react';
import { cx } from './cx';

/** The limits under a picture, one fact per line. A line that is null, undefined, false or '' is left out; with no line left, no band is drawn. */
export function CaptionBand(props: { lines: readonly ReactNode[]; className?: string }) {
  const { lines, className } = props;
  const shown = lines.filter((l) => l !== null && l !== undefined && l !== false && l !== '');
  if (shown.length === 0) return null;
  return (
    <ul className={cx('capband', className)}>
      {shown.map((line, i) => (
        <li key={i}>{line}</li>
      ))}
    </ul>
  );
}
