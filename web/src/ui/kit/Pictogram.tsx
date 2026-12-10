import { cx } from './cx';
import { PICTOGRAMS, type PictogramName, type PictogramShape } from './pictograms';

export type { PictogramName } from './pictograms';

/**
 * One of the 37 pictograms of the design, drawn inline so that it takes the colour of its key (SPEC 4).
 * A pictogram inside a key or a row that has words is decoration (no `label`); a pictogram that stands
 * alone for a word carries that word as `label` in the page's language (SPEC 6.10).
 * No colour and no stroke width here: the classes in system.css carry them. On a page the class sizes it
 * (28 px, `pg--l` 40 px) and there is no width, height or style attribute. `x`, `y`, `width` and `height`
 * are for a pictogram placed inside a drawing (a nested svg): they are written as attributes, and the size
 * also as an inline style so that the class's 28 px does not win over it.
 */
export function Pictogram(props: {
  name: PictogramName;
  label?: string;
  size?: 'l';
  className?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}) {
  const { name, label, size, className, x, y, width, height } = props;
  const sized = width !== undefined || height !== undefined;
  return (
    <svg
      className={cx('pg', `pg-${name}`, size === 'l' && 'pg--l', className)}
      viewBox="0 0 32 32"
      focusable="false"
      role={label ? 'img' : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : 'true'}
      x={x}
      y={y}
      width={width}
      height={height}
      style={sized ? { width, height } : undefined}
    >
      {(PICTOGRAMS[name] as readonly PictogramShape[]).map((shape, i) =>
        shape.t === 'path' ? (
          <path key={i} className={shape.c} d={shape.d} strokeDasharray={shape.dash} />
        ) : (
          <circle key={i} className={shape.c} cx={shape.cx} cy={shape.cy} r={shape.r} />
        ),
      )}
    </svg>
  );
}
