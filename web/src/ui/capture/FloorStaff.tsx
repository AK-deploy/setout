import { Staff, level } from '../kit';
import { storeyName, type Project } from '../../../../shared/types';
import { whereText, type Lang } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { SITE } from './site-words';
import { tell, type T } from './words';

export interface FloorCell {
  value: number | 'all';
  mark: string;
  level?: string;
  name: string;
  word?: boolean;
}

/** The cells of the floor staff, top floor first, then 'All'. A floor whose level the project does not hold has no level figure and is named by its floor alone. */
export function floorCells(project: Pick<Project, 'elements' | 'levels'>, lang: Lang, t: T): FloorCell[] {
  const storeys = [...new Set(project.elements.map((e) => e.storey))].sort((a, b) => b - a);
  const cells: FloorCell[] = storeys.map((s) => {
    const floor = whereText(storeyName(s), lang).replace(/^./, (c) => c.toUpperCase());
    const m = project.levels[s];
    return {
      value: s,
      mark: s === 0 ? 'G' : String(s),
      ...(m === undefined ? { name: floor } : { level: level(m), name: tell(t, SITE.floorLevel, { floor, level: level(m) }) }),
    };
  });
  cells.push({ value: 'all', mark: tell(t, SITE.all), name: tell(t, SITE.allFloors), word: true });
  return cells;
}

/** The floors to check, as the levelling staff at the scene's left edge. */
export function FloorStaff(props: {
  project: Pick<Project, 'elements' | 'levels'>;
  value: number | 'all';
  onChange: (value: number | 'all') => void;
  /** a check is running: the staff cannot be changed */
  inert?: boolean;
}) {
  const { project, value, onChange, inert } = props;
  const { t, lang } = useT();
  return <Staff label={tell(t, SITE.floors)} cells={floorCells(project, lang, t)} value={value} onChange={onChange} edge {...(inert ? { inert: true } : {})} />;
}
