import type { AnchorPlacement } from '../../../../shared/api';
import { fill } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { Notice } from '../kit/Notice';
import { FoldRow, Rows } from '../kit/Rows';
import { Tag } from '../kit/Tag';
import { FACE_ORDER, MAX_SHEETS, PLACEMENT_OF, SHEET_HEIGHTS_M } from './plan';
import { S8_WORDS } from './s8-words';
import { FACE_WORDS, NEW_WORDS, PLAN_WORDS } from './words';

const heightText = (h: number): string => `${Number.isInteger(h) ? h.toFixed(1) : String(h)} m`;

/** Where one sheet stands on its column: the face and the height of its code. The fold of a schedule row. */
export function SheetWhere({ anchor, onChange }: { anchor: AnchorPlacement; onChange: (patch: Partial<AnchorPlacement>) => void }) {
  const { t } = useT();
  const own = !SHEET_HEIGHTS_M.some((h) => h === anchor.height);
  return (
    <>
      <label className="fldl">
        <span className="lab">{t(...PLAN_WORDS.face)}</span>
        <select className="fld" value={anchor.face} onChange={(e) => onChange({ face: e.target.value as AnchorPlacement['face'] })}>
          {FACE_ORDER.map((word) => (
            <option key={word} value={PLACEMENT_OF[word]}>
              {t(...FACE_WORDS[word])}
            </option>
          ))}
        </select>
      </label>
      <label className="fldl">
        <span className="lab">{t(...PLAN_WORDS.height)}</span>
        <select className="fld" value={String(anchor.height)} onChange={(e) => onChange({ height: Number(e.target.value) })}>
          {own ? <option value={String(anchor.height)}>{heightText(anchor.height)}</option> : null}
          {SHEET_HEIGHTS_M.map((h) => (
            <option key={h} value={String(h)}>
              {heightText(h)}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

/** The sheets chosen on the plan as a ruled schedule: a tag and the column it stands on; a row opens to the sheet's face and height. Nothing is drawn while no sheet is chosen. */
export function SheetSchedule({ anchors, onChange }: { anchors: readonly AnchorPlacement[]; onChange: (index: number, patch: Partial<AnchorPlacement>) => void }) {
  const { t } = useT();
  if (anchors.length === 0) return null;
  return (
    <>
      <Rows as="ul" label={t(...NEW_WORDS.sheets)} className="sched">
        {anchors.map((a, i) => (
          <FoldRow
            key={`${a.node}-${i}`}
            summary={
              <>
                <Tag>{`P${i + 1}`}</Tag>
                <span className="fig" role="img" aria-label={fill(t(...S8_WORDS.onColumn), { grid: a.node })}>
                  {a.node}
                </span>
              </>
            }
          >
            <SheetWhere anchor={a} onChange={(patch) => onChange(i, patch)} />
          </FoldRow>
        ))}
      </Rows>
      {anchors.length >= MAX_SHEETS ? <Notice>{t(...PLAN_WORDS.eight)}</Notice> : null}
    </>
  );
}
