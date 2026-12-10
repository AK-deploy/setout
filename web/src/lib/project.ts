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
const JOBS_KEY = 'jobs';

/** A stored list of jobs: an array of objects with a string id and a string name; anything else gives none. */
function storedJobs(key: string): OwnProject[] {
  const stored = recall<unknown>(key);
  if (!Array.isArray(stored)) return [];
  const mine: OwnProject[] = [];
  for (const entry of stored) {
    if (entry && typeof entry === 'object' && typeof (entry as OwnProject).id === 'string' && typeof (entry as OwnProject).name === 'string') {
      mine.push({ id: (entry as OwnProject).id, name: (entry as OwnProject).name });
    }
  }
  return mine;
}

/** The projects this browser made, newest first as stored; none when nothing is stored. */
export function ownProjects(): OwnProject[] {
  return storedJobs(PROJECTS_KEY);
}

/** Puts the project first, drops an older entry with the same id, keeps the newest 20. */
export function rememberProject(project: OwnProject): void {
  const others = ownProjects().filter((p) => p.id !== project.id);
  remember(PROJECTS_KEY, [{ id: project.id, name: project.name }, ...others].slice(0, 20));
}

/** Notes that one of a job's own pages was opened on this phone: the job goes first. A local value; the server is not told. At most 20 are kept. */
export function rememberJob(job: OwnProject): void {
  const others = storedJobs(JOBS_KEY).filter((j) => j.id !== job.id);
  remember(JOBS_KEY, [{ id: job.id, name: job.name }, ...others].slice(0, 20));
}

/** The jobs this phone holds: those it opened, most recent first, then the projects it made and never opened; each once. None on a phone's first visit. */
export function heldJobs(): OwnProject[] {
  const seen = new Set<string>();
  const out: OwnProject[] = [];
  for (const j of [...storedJobs(JOBS_KEY), ...ownProjects()]) {
    if (!seen.has(j.id)) {
      seen.add(j.id);
      out.push(j);
    }
  }
  return out;
}

/** Drops a job the server no longer has from both lists. */
export function forgetJob(id: string): void {
  remember(JOBS_KEY, storedJobs(JOBS_KEY).filter((j) => j.id !== id));
  remember(PROJECTS_KEY, ownProjects().filter((j) => j.id !== id));
}
