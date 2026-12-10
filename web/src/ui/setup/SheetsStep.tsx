import { ApiFailure } from '../../lib/api';
import { useT } from '../../lib/i18n';
import type { SpecForm } from '../../lib/specForm';
import { Notice } from '../kit/Notice';
import { SheetPlan } from './SheetPlan';
import { SheetSchedule } from './SheetSchedule';
import { type StageChoice, TodayRows } from './TodayRows';
import { toggleSheet } from './plan';
import type { NewProjectState } from './useNewProject';
import { NEW_WORDS } from './words';

/** Step two, the drawing's side: the plan with every column a square to press. The page shows this step only when every bay is a number. */
export function SheetsField({ p }: { p: NewProjectState }) {
  return (
    <SheetPlan
      baysX={p.baysX.map(Number)}
      baysZ={p.baysZ.map(Number)}
      anchors={p.form.anchors}
      onToggle={(node) => p.update({ anchors: toggleSheet(p.form.anchors, node) })}
    />
  );
}

/** Step two, the strip's side: the sheets chosen, the place and what stands today, and what a save answered. */
export function SheetsPanel({ p }: { p: NewProjectState }) {
  const { t } = useT();
  const { form } = p;
  const stage: StageChoice = { cast: form.castStoreys, brick: form.brickworkStoreys, columnsAbove: form.columnsAbove, edge: form.edgeProtection, scaffold: form.scaffold };
  const onStage = (patch: Partial<StageChoice>) => {
    const next: Partial<SpecForm> = {};
    if (patch.cast !== undefined) next.castStoreys = patch.cast;
    if (patch.brick !== undefined) next.brickworkStoreys = patch.brick;
    if (patch.columnsAbove !== undefined) next.columnsAbove = patch.columnsAbove;
    if (patch.edge !== undefined) next.edgeProtection = patch.edge;
    if (patch.scaffold !== undefined) next.scaffold = patch.scaffold;
    p.update(next);
  };
  return (
    <>
      <SheetSchedule anchors={form.anchors} onChange={(i, patch) => p.update({ anchors: form.anchors.map((a, k) => (k === i ? { ...a, ...patch } : a)) })} />
      <TodayRows storeys={p.storeys} value={stage} place={form.place} onChange={onStage} onPlace={(place) => p.update({ place })} />
      {p.problem !== undefined ? (
        <Notice alert>
          <span lang="en">{p.problem}</span>
        </Notice>
      ) : null}
      {p.saveFailure instanceof ApiFailure ? (
        p.saveFailure.status === 0 ? (
          <Notice alert>{t(...NEW_WORDS.noConnection)}</Notice>
        ) : (
          <Notice alert>
            <span lang="en">{p.saveFailure.message}</span>
          </Notice>
        )
      ) : null}
    </>
  );
}
