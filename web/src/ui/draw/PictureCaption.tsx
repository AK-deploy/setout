import { Fragment } from 'react';
import { sentences } from '../../../../shared/words';

export interface PictureCaptionProps {
  lines: readonly string[];
  /** The tight band of the revision: each sentence of a line stands in its own span. */
  tight?: boolean;
  /** The band of a simulated picture, with its narrower lines. Used with `tight`. */
  sim?: boolean;
}

/** The ink caption band under a picture: one line each, and nothing when there are no lines. */
export function PictureCaption({ lines, tight, sim }: PictureCaptionProps) {
  if (lines.length === 0) return null;
  if (!tight) {
    return (
      <ul className="capband">
        {lines.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
    );
  }
  return (
    <ul className={sim ? 'capband capband--tight capband--sim' : 'capband capband--tight'}>
      {lines.map((line, i) => (
        <li key={i}>
          {sentences(line).map((s, j) => (
            <Fragment key={j}>
              {j > 0 ? ' ' : null}
              <span>{s}</span>
            </Fragment>
          ))}
        </li>
      ))}
    </ul>
  );
}

/** The short sample of a line, before the sentence that names it: the design line or the ring. */
export function LineSwatch({ kind }: { kind: 'design' | 'ring' }) {
  return <i className={kind === 'ring' ? 'swatch swatch--ring' : 'swatch'} aria-hidden="true" />;
}
