import type { ReactNode, SyntheticEvent } from 'react';
import { useT } from '../../lib/i18n';
import { CONCRETE_GRADES, STEEL_GRADES, gradeCells, gradeOf } from '../../lib/specForm';
import { Cut } from '../kit/Cut';
import { HATCH } from '../kit/HatchDefs';
import { Pictogram } from '../kit/Pictogram';
import { figId } from './figures';
import { S8_WORDS } from './s8-words';

export type GradeKey = 'concreteGrade' | 'steelGrade';

export interface GradeCutsProps {
  concrete: string;
  steel: string;
  boxed: ReadonlySet<string>;
  onChange: (key: GradeKey, value: string) => void;
  onTouch: (id: string) => void;
}

const concreteSwatch = (
  <svg className="sw" viewBox="0 0 32 24" aria-hidden="true" focusable="false">
    <rect className="sw-edge" x={1.25} y={2.25} width={29.5} height={19.5} style={{ fill: HATCH.concrete }} />
  </svg>
);

const steelSwatch = (
  <svg className="sw" viewBox="0 0 32 24" aria-hidden="true" focusable="false">
    <path className="sw-bar" d="M1 12h30" />
    <path className="sw-rib" d="M6 8l3 8M13 8l3 8M20 8l3 8M27 8l3 8" />
  </svg>
);

/** The two grades: a hatch that says which material, and its cells. */
export function GradeCuts({ concrete, steel, boxed, onChange, onTouch }: GradeCutsProps) {
  const { t } = useT();
  const row = (key: GradeKey, list: readonly string[], text: string, name: string, swatch: ReactNode) => {
    const id = figId(key);
    const cells = gradeCells(list, text);
    const touched = (_e: SyntheticEvent) => onTouch(id);
    return (
      <div className={boxed.has(id) ? "gr is-unsure" : "gr"} id={id} onFocus={touched} onPointerDown={touched}>
        {swatch}
        <Cut fig label={name} options={cells.map((c) => ({ value: c, label: c }))} value={gradeOf(cells, text) ?? ''} onChange={(v) => onChange(key, v)} />
        {boxed.has(id) ? (
          <>
            <span className="uq" aria-hidden="true">
              <Pictogram name="query" />
            </span>
            <span className="sr">{t(...S8_WORDS.check)}</span>
          </>
        ) : null}
      </div>
    );
  };
  return (
    <div className="grades">
      {row('concreteGrade', CONCRETE_GRADES, concrete, t(...S8_WORDS.concrete), concreteSwatch)}
      {row('steelGrade', STEEL_GRADES, steel, t(...S8_WORDS.steel), steelSwatch)}
    </div>
  );
}
