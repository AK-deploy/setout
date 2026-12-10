import type { CheckRun } from '../../../../shared/api';
import { BRAND } from '../../../../shared/brand';
import { reviewList } from '../../../../shared/findings';
import type { BuildingElement } from '../../../../shared/types';
import { level } from '../kit/format';

/** The part the model page sights first: the worst open finding of the last check, else the first ground-floor column, else the first part given. */
export function firstElement(elements: readonly BuildingElement[], run?: Pick<CheckRun, 'mode' | 'findings'>): BuildingElement | undefined {
  if (run && run.mode !== 'standin') {
    for (const f of reviewList([...run.findings])) {
      if (f.decision) continue;
      const found = elements.find((el) => el.id === f.elementId);
      if (found) return found;
    }
  }
  return elements.find((el) => el.kind === 'column' && el.storey === 0) ?? elements[0];
}

/** The next or the previous shown part in the schedule's order, round the ends. */
export function stepElement(
  elements: readonly BuildingElement[],
  shown: (el: BuildingElement) => boolean,
  id: string | undefined,
  dir: 1 | -1,
): BuildingElement | undefined {
  const list = elements.filter(shown);
  if (list.length === 0) return undefined;
  const at = list.findIndex((el) => el.id === id);
  const from = at >= 0 ? at : dir === 1 ? -1 : 0;
  return list[(from + dir + list.length) % list.length];
}

/** The two figures of a part's tag: its grid mark and its one level (the top a beam or slab reaches, else its floor). */
export function sightOf(
  element: Pick<BuildingElement, 'kind' | 'grid' | 'storey' | 'props'>,
  levels: readonly number[],
): { mark: string; level?: string } {
  const mark = element.grid;
  if (element.kind === 'scaffold') return { mark };
  if (element.kind === 'beam' || element.kind === 'plinth_beam' || element.kind === 'slab') {
    const top = parseFloat(String(element.props['Top level']));
    if (Number.isFinite(top)) return { mark, level: level(top) };
  }
  const floor = levels[element.storey];
  if (typeof floor === 'number') return { mark, level: level(floor) };
  return { mark };
}

function read(key: string): boolean {
  try {
    if (typeof sessionStorage === 'undefined') return false;
    return sessionStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function write(key: string): void {
  try {
    if (typeof sessionStorage === 'undefined') return;
    sessionStorage.setItem(key, '1');
  } catch {
    // storage that refuses keeps nothing
  }
}

const cueKey = (projectId: string): string => `${BRAND.slug}.cue.${projectId}`;
const PRESSED_KEY = `${BRAND.slug}.pressed`;

/** Whether the sighting cue already ran for this model in this session. */
export function cueSeen(projectId: string): boolean {
  return read(cueKey(projectId));
}

export function markCueSeen(projectId: string): void {
  write(cueKey(projectId));
}

/** Whether the person has pressed the model in this session. */
export function hasPressed(): boolean {
  return read(PRESSED_KEY);
}

export function markPressed(): void {
  write(PRESSED_KEY);
}
