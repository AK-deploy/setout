import { SAMPLE_JOB_NAME } from '../../../../shared/place/sheet';
import type { TableBox } from '../../../../shared/place/job';
import './print.css';

/** The third line of every plate: what the plate reads, not interface text, so it is not passed through t(). */
export const PLATE_MARK = 'STAND-IN';

/**
 * The stand-in plates of the table boxes, 45 by 26 mm, printed from the job's own list so that nobody types one. Every
 * character of a plate is the box's; the caption under a plate, outside its cut line, says which box it is for.
 */
export function Plates({ boxes, sets = 2, current }: { boxes: readonly TableBox[]; sets?: number; current?: boolean }) {
  const cells = Array.from({ length: sets }, (_, set) => boxes.map((box) => ({ box, key: `${set}-${box.label}` }))).flat();
  return (
    <section className="a4 pl" data-sheet="plates" data-current={current ? '' : undefined}>
      <p className="pl-note">
        <span lang="en">{SAMPLE_JOB_NAME.en}</span>
        <span lang="hi">{SAMPLE_JOB_NAME.hi}</span>
      </p>
      <div className="pl-grid">
        {cells.map(({ box, key }) => (
          <figure key={key} className="pl-cell">
            <div className="pl-plate">
              <span>{box.plate[0]}</span>
              <span>{box.plate[1]}</span>
              <span>{PLATE_MARK}</span>
            </div>
            <figcaption className="pl-for">{box.label}</figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
