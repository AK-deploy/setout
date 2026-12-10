import { useEffect, useState } from 'react';
import { SAMPLE_JOB_NAME } from '../../../../shared/place/sheet';
import { levelName, type Anchor } from '../../../../shared/types';
import { plain, whereText, type Lang } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { paths, withQuery } from '../../lib/router';

/** The address of a sheet's unit page as a link inside the product writes it (the start page, the QR sheets page, Records): marked, so the page offers Print. A printed code carries no mark. */
export function unitsPathFromApp(projectId: string, anchorId: string): string {
  return withQuery(paths.units(projectId, anchorId), { from: 'home' });
}

/** Print is offered on a laptop, and on a phone only when the page was opened from inside the product. */
export function showsPrint(query: URLSearchParams, wide: boolean): boolean {
  return wide || query.get('from') === 'home';
}

/** The page's own motion starts this long after a language was chosen: the block has dropped (S0_DROP_MS 520 of the kit, counted from the press) and 40 ms more; the choice is stored 260 ms after the press, so 300 ms from then. */
export const SETTLE_MS = 300;

/** True when no language block stands over the page: at once when a language was already chosen, else 300 ms after the choice. A screen passes it to `Sheet` as `ready`, so nothing moves under the block and the page's one drawn instruction is not spent unseen. */
export function useLanguageSettled(): boolean {
  const { chosen } = useT();
  const [settled, setSettled] = useState(chosen);
  useEffect(() => {
    if (settled || !chosen) return undefined;
    const id = setTimeout(() => setSettled(true), SETTLE_MS);
    return () => clearTimeout(id);
  }, [chosen, settled]);
  return settled;
}

/** A job's name in the page's language: the sample job has a Hindi name; any other name is the person's own and is shown as written. */
export function jobName(name: string, lang: Lang): string {
  const text = plain(name);
  return lang === 'hi' && text === SAMPLE_JOB_NAME.en ? SAMPLE_JOB_NAME.hi : text;
}

/** The room a floor sheet shows, in the page's language; the level when the sheet names no room; undefined for a sheet that is not a floor sheet. */
export function sheetRoom(anchor: Pick<Anchor, 'floor'>, lang: Lang): string | undefined {
  if (!anchor.floor) return undefined;
  return whereText(anchor.floor.room ?? levelName(anchor.floor.level), lang);
}
