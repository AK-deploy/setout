import type { CSSProperties } from 'react';
import type { AnchorPlacement } from '../../../../shared/api';
import { useT } from '../../lib/i18n';
import { PlanDrawing } from '../draw/PlanDrawing';
import { planFigures } from '../draw/plan-figures';
import { FigureField } from '../kit/FigureField';
import { cx } from '../kit/cx';
import { flagsOf } from './figures';
import { S8_WORDS } from './s8-words';

export interface SheetPlanProps {
  /** The bays in millimetres, every one written. */
  baysX: readonly number[];
  baysZ: readonly number[];
  anchors: readonly AnchorPlacement[];
  /** A column was pressed: its grid reference ('C1'). */
  onToggle: (node: string) => void;
}

/** The plan with every column a square to press: pressed, it is inked and carries its sheet's name; pressed again it lets go. The bay figures are lettered, not fields. */
export function SheetPlan({ baysX, baysZ, anchors, onToggle }: SheetPlanProps) {
  const { t } = useT();
  const flags = flagsOf(anchors);
  const figures = planFigures(baysX, baysZ, { step2: true, flags });
  return (
    <section className="view v-plan">
      <div className="dw dw-plan" style={{ aspectRatio: `${figures.width} / ${figures.height}`, minWidth: figures.width, '--nw': `${figures.width}px` } as CSSProperties}>
        <PlanDrawing figures={figures} />
        {figures.fields.map((slot) => (
          <FigureField
            key={`${slot.key}-${slot.index}`}
            readOnly
            name={t(...slot.name)}
            value={String((slot.key === 'baysX' ? baysX : baysZ)[slot.index ?? 0] ?? '')}
            className={cx(slot.key === 'baysX' && 'top')}
            style={{ left: `${slot.left}%`, top: `${slot.top}%`, width: slot.width }}
            onChange={() => undefined}
          />
        ))}
        {figures.buttons.map((slot) => (
          <button
            key={slot.ref}
            type="button"
            id={`col-${slot.ref}`}
            className="colb"
            style={{ left: `${slot.left}%`, top: `${slot.top}%` }}
            aria-pressed={slot.ref !== undefined && flags[slot.ref] !== undefined}
            aria-label={t(...slot.name)}
            onClick={() => slot.ref !== undefined && onToggle(slot.ref)}
          />
        ))}
      </div>
      <div className="vt">
        <h2 className="t-title">{t(...S8_WORDS.plan)}</h2>
      </div>
    </section>
  );
}
