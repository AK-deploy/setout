export interface PictureCaptionProps {
  lines: readonly string[];
}

/** The ink caption band under a picture: one line each, and nothing when there are no lines. */
export function PictureCaption({ lines }: PictureCaptionProps) {
  if (lines.length === 0) return null;
  return (
    <ul className="capband">
      {lines.map((line, i) => (
        <li key={i}>{line}</li>
      ))}
    </ul>
  );
}

/** The short sample of a line, before the sentence that names it: the design line or the ring. */
export function LineSwatch({ kind }: { kind: 'design' | 'ring' }) {
  return <i className={kind === 'ring' ? 'swatch swatch--ring' : 'swatch'} aria-hidden="true" />;
}
