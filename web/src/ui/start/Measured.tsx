import { useEffect, useState } from 'react';
import type { Health } from '../../../../shared/api';
import { BRAND } from '../../../../shared/brand';
import { api } from '../../lib/api';
import { useT } from '../../lib/i18n';
import { paths } from '../../lib/router';
import { FailureState, LoadingState, Sheet, TitleBlock } from '../kit';
import { MEASURED_TITLE, measuredNotes } from './measured';
import { Notes } from './Notes';

/** What was measured: the sheet of general notes, a state of the Settings route. The notes come from what the server reports. */
export function Measured() {
  const { t } = useT();
  const [health, setHealth] = useState<Health>();
  const [failure, setFailure] = useState<unknown>();
  const [turn, setTurn] = useState(0);

  useEffect(() => {
    let alive = true;
    setFailure(undefined);
    api
      .health()
      .then((h) => alive && setHealth(h))
      .catch((e: unknown) => alive && setFailure(e));
    return () => {
      alive = false;
    };
  }, [turn]);

  const title = t(...MEASURED_TITLE);
  const groups = health ? measuredNotes(health) : undefined;
  const count = groups?.reduce((n, g) => n + g.notes.length, 0);

  let field;
  if (failure !== undefined) field = <FailureState failure={failure} onRetry={() => setTurn((v) => v + 1)} />;
  else if (!groups) field = <LoadingState />;
  else field = <Notes groups={groups.map((g) => ({ title: t(...g.title), notes: g.notes.map((n) => t(...n)) }))} />;

  return (
    <Sheet
      className="notes-sheet"
      title={title}
      h1={title}
      field={field}
      foot={<TitleBlock back={paths.settings} title={title} sub={BRAND.name} {...(count !== undefined ? { mark: count, markName: t(`${count} notes`, `${count} नोट`) } : {})} />}
    />
  );
}
