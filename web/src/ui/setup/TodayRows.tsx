import type { ScaffoldFace } from '../../../../shared/frame';
import { useT } from '../../lib/i18n';
import { countWrong } from '../../lib/specForm';
import { Cut } from '../kit/Cut';
import { FigureField } from '../kit/FigureField';
import { Pictogram } from '../kit/Pictogram';
import { Row, Rows } from '../kit/Rows';
import { TextField } from '../kit/TextField';
import { figId } from './figures';
import { FACE_ORDER } from './plan';
import { FACE_WORDS, NEW_WORDS, PLAN_WORDS } from './words';

/** What the person said stands today. An empty string is 'not chosen yet': nothing is chosen for them. */
export interface StageChoice {
  cast: string;
  brick: string;
  columnsAbove: boolean;
  edge: '' | 'yes' | 'no';
  scaffold: ScaffoldFace | '';
}

export interface TodayRowsProps {
  /** The storeys the section draws. */
  storeys: number;
  value: StageChoice;
  place: string;
  onChange: (patch: Partial<StageChoice>) => void;
  onPlace: (text: string) => void;
}

/** The place and the facts of what stands today, as ruled rows. Every fact starts unchosen. */
export function TodayRows({ storeys, value, place, onChange, onPlace }: TodayRowsProps) {
  const { t } = useT();
  const cast = Number(value.cast);
  // Brickwork cannot be ahead of the cast frame (validateSpec).
  const most = value.cast.trim() !== '' && Number.isInteger(cast) && cast >= 0 && cast <= storeys ? cast : storeys;
  const edgeOptions: readonly { value: StageChoice['edge']; label: string }[] = [
    { value: 'yes', label: t(...PLAN_WORDS.up) },
    { value: 'no', label: t(...PLAN_WORDS.none) },
  ];
  return (
    <Rows as="ul" label={t(...PLAN_WORDS.today)} className="today">
      <Row>
        <TextField id="np-place" label={t(...NEW_WORDS.place)} placeholder={t(...NEW_WORDS.place)} value={place} maxLength={80} onChange={onPlace} />
      </Row>
      <Row label={t(...PLAN_WORDS.cast)}>
        <FigureField
          id={figId('castStoreys')}
          name={t(...PLAN_WORDS.cast)}
          value={value.cast}
          state={countWrong(value.cast, 0, storeys) ? 'wrong' : undefined}
          onChange={(v) => onChange({ cast: v })}
        />
      </Row>
      <Row label={t(...PLAN_WORDS.brick)}>
        <FigureField
          id={figId('brickworkStoreys')}
          name={t(...PLAN_WORDS.brick)}
          value={value.brick}
          state={countWrong(value.brick, 0, most) ? 'wrong' : undefined}
          onChange={(v) => onChange({ brick: v })}
        />
      </Row>
      <Row label={t(...PLAN_WORDS.edge)}>
        <div id={figId('edgeProtection')}>
          <Cut label={t(...PLAN_WORDS.edge)} options={edgeOptions} value={value.edge} onChange={(v) => onChange({ edge: v })} />
        </div>
      </Row>
      <Row label={t(...PLAN_WORDS.scaffold)}>
        <select
          className="fld"
          id={figId('scaffold')}
          aria-label={t(...PLAN_WORDS.scaffold)}
          value={value.scaffold}
          onChange={(e) => onChange({ scaffold: e.target.value as StageChoice['scaffold'] })}
        >
          <option value="" />
          <option value="none">{t(...PLAN_WORDS.none)}</option>
          {FACE_ORDER.map((word) => (
            <option key={word} value={word}>
              {t(...FACE_WORDS[word])}
            </option>
          ))}
        </select>
      </Row>
      <Row>
        <label className="np-tick">
          <input type="checkbox" className="sr" checked={value.columnsAbove} onChange={(e) => onChange({ columnsAbove: e.target.checked })} />
          <span className="np-box" aria-hidden="true">
            {value.columnsAbove ? <Pictogram name="tick" /> : null}
          </span>
          <span>{t(...PLAN_WORDS.columnsAbove)}</span>
        </label>
      </Row>
    </Rows>
  );
}
