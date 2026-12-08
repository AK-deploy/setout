import { DEMO_PROJECT_ID } from '../../../../shared/demo';
import type { OwnProject } from '../../lib/project';

export type StartLink = 'drawing' | 'checks' | 'model' | 'settings';

/** What the start page offers: the two buttons of the foot band, the links under the words, and the project the 3D model link opens. */
export interface StartActions {
  main: { kind: 'site' } | { kind: 'continue'; project: OwnProject };
  other: { kind: 'drawing' } | { kind: 'site' };
  links: StartLink[];
  modelProject: string;
}

/** A first visit starts on the virtual site; a person with a project of their own continues it. `mine` is newest first. */
export function startActions(mine: readonly OwnProject[]): StartActions {
  const latest = mine[0];
  if (!latest) {
    return { main: { kind: 'site' }, other: { kind: 'drawing' }, links: ['checks', 'model', 'settings'], modelProject: DEMO_PROJECT_ID };
  }
  return { main: { kind: 'continue', project: latest }, other: { kind: 'site' }, links: ['drawing', 'checks', 'model', 'settings'], modelProject: latest.id };
}
