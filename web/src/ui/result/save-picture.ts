import { useState } from 'react';
import { BRAND } from '../../../../shared/brand';
import type { CheckRun } from '../../../../shared/api';
import { api } from '../../lib/api';

/** Keeps the picture of a check on the device: the stored picture, as a file. A failed load is the caller's to show. */
async function savePhoto(run: CheckRun): Promise<void> {
  const url = await api.image(run.images.photo);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${BRAND.slug}-${run.projectId}-${run.anchorId}.jpg`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** Saving the picture of a check: the action, and the reason it failed when it did. Phone and laptop share it. */
export function useSavePicture(run: CheckRun): { save: () => void; failure: string | undefined } {
  const [failure, setFailure] = useState<string | undefined>();
  const save = () => {
    setFailure(undefined);
    savePhoto(run).catch((reason: unknown) => {
      if (!(reason instanceof Error)) throw reason;
      setFailure(reason.message);
    });
  };
  return { save, failure };
}
