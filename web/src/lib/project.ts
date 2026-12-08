import { useEffect, useState } from 'react';
import { DEMO_PROJECT_ID, demoProject } from '../../../shared/demo';
import type { Project } from '../../../shared/types';
import { ApiFailure, api } from './api';

let demo: Project | undefined;

export function getDemo(): Project {
  demo ??= demoProject();
  return demo;
}

export type Loaded = { state: 'loading' } | { state: 'ready'; project: Project } | { state: 'error'; message: string };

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
      .catch((e) => alive && setLoaded({ state: 'error', message: e instanceof ApiFailure ? e.message : 'The project could not be loaded.' }));
    return () => {
      alive = false;
    };
  }, [id]);
  return loaded;
}
