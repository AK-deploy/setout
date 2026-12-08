import { useEffect, useState } from 'react';
import { api } from '../../lib/api';

/** A picture stored with a check. It is fetched with the session header, so a plain <img src> cannot load it. */
export function useStoredImage(path: string | undefined): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!path) return;
    let alive = true;
    let made: string | undefined;
    api
      .image(path)
      .then((u) => {
        made = u;
        if (alive) setUrl(u);
        else URL.revokeObjectURL(u);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
      setUrl(undefined);
    };
  }, [path]);
  return url;
}
