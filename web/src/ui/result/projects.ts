import { useEffect, useState } from 'react';
import type { CheckRun } from '../../../../shared/api';
import { DEMO_PROJECT_ID } from '../../../../shared/demo';
import type { Project } from '../../../../shared/types';
import { api } from '../../lib/api';
import { getDemo } from '../../lib/project';
import { resultOf } from './model';

/**
 * Each project of a list of checks once: the built-in one from the product, any other from the server. A project that
 * cannot be loaded is absent from the map, and its rows then name the sheet by its id alone.
 */
export function useProjectsOf(runs: readonly Pick<CheckRun, 'projectId'>[]): ReadonlyMap<string, Project> {
  const ids = [...new Set(runs.map((r) => r.projectId))].sort();
  const key = ids.join(',');
  const [loaded, setLoaded] = useState<ReadonlyMap<string, Project>>(new Map());

  useEffect(() => {
    let alive = true;
    for (const id of key === '' ? [] : key.split(',')) {
      if (id === DEMO_PROJECT_ID) continue;
      api
        .project(id)
        .then((project) => {
          if (alive) setLoaded((now) => new Map(now).set(id, project));
        })
        .catch(() => undefined);
    }
    return () => {
      alive = false;
    };
  }, [key]);

  const map = new Map<string, Project>();
  for (const id of ids) {
    if (id === DEMO_PROJECT_ID) map.set(id, getDemo());
    else {
      const project = loaded.get(id);
      if (project) map.set(id, project);
    }
  }
  return map;
}

/** What the list of checks says of itself: the checks most recent first, how many findings are still to decide, and the projects in that order. */
export function listFacts(runs: readonly CheckRun[]): { ordered: CheckRun[]; left: number; projects: { id: string; name: string }[] } {
  const ordered = [...runs].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const left = ordered.reduce((sum, run) => sum + resultOf(run).undecided.length, 0);
  const projects: { id: string; name: string }[] = [];
  for (const run of ordered) {
    if (!projects.some((p) => p.id === run.projectId)) projects.push({ id: run.projectId, name: run.projectName });
  }
  return { ordered, left, projects };
}
