import type { CheckRun } from '../../../shared/api';
import { api } from '../lib/api';
import { remember } from '../lib/session';
import { CheckStopped } from './problem';

/**
 * Send a photograph the person chose to the server, which finds the sheet in it, solves the camera and places the design. The
 * browser places nothing. No sheet is named (the photo may show any of this project's sheets), and no scope or floor is sent: the
 * server's own defaults, everything in view on all floors, are what the page offers.
 */
export async function sendPhotoCheck(projectId: string, photo: Blob, signal?: AbortSignal): Promise<CheckRun> {
  try {
    const { run } = await api.photoCheck({ projectId }, photo, signal);
    remember('lastRun', { id: run.id, projectId: run.projectId });
    return run;
  } catch (e) {
    // web/src/lib/api.ts reports an aborted request as 'offline', and a person who pressed Stop waiting is not offline.
    if (signal?.aborted) throw new CheckStopped();
    throw e;
  }
}
