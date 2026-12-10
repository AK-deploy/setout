import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { DEFAULT_EXPECTED_MS, expectedMs } from './wait-time';

/**
 * True only when the server has said there is no model connected. False until it answers, and false when the request fails:
 * the notice is shown on the server's word, not on a guess.
 */
export function useNoModel(): boolean {
  const [noModel, setNoModel] = useState(false);
  useEffect(() => {
    let live = true;
    api
      .health()
      .then((health) => {
        if (live) setNoModel(health.mode !== 'live');
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  return noModel;
}

/**
 * The seconds each check made by a model has taken in this browser's list of checks, or undefined until they are known and
 * when the request fails. Checks made with no model are not counted: they ran no model.
 */
export function useCheckTimes(): readonly number[] | undefined {
  const [times, setTimes] = useState<readonly number[] | undefined>(undefined);
  useEffect(() => {
    let live = true;
    api
      .checks()
      .then((runs) => {
        if (live) setTimes(runs.filter((run) => run.mode === 'live').map((run) => Math.round(run.durationMs / 1000)));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  return times;
}

/**
 * The expected length of a check on this phone, for the wait's string. DEFAULT_EXPECTED_MS until the list of checks is known,
 * and when the request fails: the string is a drawing of time, never a result.
 */
export function useExpectedCheckMs(): number {
  const [ms, setMs] = useState<number>(DEFAULT_EXPECTED_MS);
  useEffect(() => {
    let live = true;
    api
      .checks()
      .then((runs) => {
        if (live) setMs(expectedMs(runs));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  });
  return ms;
}
