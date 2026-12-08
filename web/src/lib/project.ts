import { useEffect, useState } from 'react';
import { DEMO_PROJECT_ID, demoProject } from '../../../shared/demo';
import type { Project } from '../../../shared/types';
import { ApiFailure, api } from './api';
import { recall, remember } from './session';

let demo: Project | undefined;

export function getDemo(): Project {
  demo ??= demoProject();
  return demo;
}

export type Loaded = { state: 'loading' } | { state: 'ready'; project: Project } | { state: 'error'; message: string; failure: unknown };

/** The demo project is built in the browser; any other is fetched by the id in its QR link. */
export function useProject(id: string): Loaded {
  const [loaded, setLoaded] = useState<Loaded>(() => (id === DEMO_PROJECT_ID ? { state: 'ready', project: getDemo() } : { state: 'loading' }));
  useEffect(() => {
    if (id === DEMO_PROJECT_ID) {
      setLoaded({ state: 'ready', project: getDemo() });
      return;
    }
    let alive = true;
    setLoaded({ state: 'loading' });
    api
      .project(id)
      .then((project) => alive && setLoaded({ state: 'ready', project }))
      .catch((e) => alive && setLoaded({ state: 'error', message: e instanceof ApiFailure ? e.message : 'The project could not be loaded.', failure: e }));
    return () => {
      alive = false;
    };
  }, [id]);
  return loaded;
}

/** A project made in this browser, as the project form stores it. */
export interface OwnProject {
  id: string;
  name: string;
}

const PROJECTS_KEY = 'projects';

/** The projects this browser made, newest first as stored; none when nothing is stored. */
export function ownProjects(): OwnProject[] {
  const stored = recall<unknown>(PROJECTS_KEY);
  if (!Array.isArray(stored)) return [];
  const mine: OwnProject[] = [];
  for (const entry of stored) {
    if (entry && typeof entry === 'object' && typeof (entry as OwnProject).id === 'string' && typeof (entry as OwnProject).name === 'string') {
      mine.push({ id: (entry as OwnProject).id, name: (entry as OwnProject).name });
    }
  }
  return mine;
}

/** Puts the project first, drops an older entry with the same id, keeps the newest 20. */
export function rememberProject(project: OwnProject): void {
  const others = ownProjects().filter((p) => p.id !== project.id);
  remember(PROJECTS_KEY, [{ id: project.id, name: project.name }, ...others].slice(0, 20));
}
