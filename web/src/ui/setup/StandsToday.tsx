import type { ScaffoldFace } from '../../../../shared/frame';
import { fill } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { Field } from '../kit/Field';
import { FACE_ORDER } from './plan';
import { FACE_WORDS, PLAN_WORDS } from './words';
import './project.css';

/** What the person said stands today. An empty string is "not chosen yet": nothing is chosen for them. */
export interface StageChoice {
  cast: string;
  brick: string;
  columnsAbove: boolean;
  edge: '' | 'yes' | 'no';
  scaffold: ScaffoldFace | '';
}

/** The facts of what stands today. Every choice starts empty. */
export function StandsToday({ storeys, value, onChange }: { storeys: number; value: StageChoice; onChange: (patch: Partial<StageChoice>) => void }) {
  const { t } = useT();
  const counts = Array.from({ length: storeys + 1 }, (_, n) => n);
  const countOptions = counts.map((n) => (
    <option key={n} value={String(n)}>
      {fill(t(...PLAN_WORDS.of), { n, total: storeys })}
    </option>
  ));
  return (
    <div className="pj-form">
      <Field label={t(...PLAN_WORDS.cast)}>
        <select value={value.cast} onChange={(e) => onChange({ cast: e.target.value })}>
          <option value="" />
          {countOptions}
        </select>
      </Field>
      <Field label={t(...PLAN_WORDS.brick)}>
        <select value={value.brick} onChange={(e) => onChange({ brick: e.target.value })}>
          <option value="" />
          {countOptions}
        </select>
      </Field>
      <Field label={t(...PLAN_WORDS.edge)}>
        <select value={value.edge} onChange={(e) => onChange({ edge: e.target.value as StageChoice['edge'] })}>
          <option value="" />
          <option value="yes">{t(...PLAN_WORDS.up)}</option>
          <option value="no">{t(...PLAN_WORDS.none)}</option>
        </select>
      </Field>
      <Field label={t(...PLAN_WORDS.scaffold)}>
        <select value={value.scaffold} onChange={(e) => onChange({ scaffold: e.target.value as StageChoice['scaffold'] })}>
          <option value="" />
          <option value="none">{t(...PLAN_WORDS.none)}</option>
          {FACE_ORDER.map((word) => (
            <option key={word} value={word}>
              {t(...FACE_WORDS[word])}
            </option>
          ))}
        </select>
      </Field>
      <label className="pj-tick full">
        <input type="checkbox" checked={value.columnsAbove} onChange={(e) => onChange({ columnsAbove: e.target.checked })} />
        <span>{t(...PLAN_WORDS.columnsAbove)}</span>
      </label>
    </div>
  );
}
