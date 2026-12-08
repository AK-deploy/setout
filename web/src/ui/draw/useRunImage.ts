import { useEffect, useState } from 'react';
import { api, ApiFailure } from '../../lib/api';

/** A stored picture's load: loading, the object URL, or the sentence of the failure. */
export type RunImage = { state: 'loading' } | { state: 'ready'; url: string } | { state: 'failed'; message: string };

/** Fetches a stored picture with the session header. A failure is reported, never swallowed. */
export function useRunImage(path: string | undefined): RunImage {
  const [image, setImage] = useState<{ path: string; value: RunImage }>();

  useEffect(() => {
    if (!path) return;
    let alive = true;
    let made: string | undefined;
    api
      .image(path)
      .then((url) => {
        if (alive) {
          made = url;
          setImage({ path, value: { state: 'ready', url } });
        } else URL.revokeObjectURL(url);
      })
      .catch((e: unknown) => {
        if (alive) setImage({ path, value: { state: 'failed', message: e instanceof ApiFailure ? e.message : e instanceof Error ? e.message : String(e) } });
      });
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [path]);

  // A result for another path is not this path's result.
  return image && image.path === path ? image.value : { state: 'loading' };
}
