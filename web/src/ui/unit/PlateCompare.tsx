import { useT } from '../../lib/i18n';
import { Chars, Compare, Pictogram } from '../kit';
import type { UnitCheck } from '../../../../shared/unit/types';
import { EndMark } from './AnswerHead';
import { compareOf } from './compare-view';
import './answer.css';

/** The plate against the order line: each line a label above its cells, the plate's cells with a comparator tick under each, the order line under them with its tick or cross at the margin. */
export function PlateCompare({ check }: { check: UnitCheck }) {
  const { t } = useT();
  const groups = compareOf(check);
  if (groups.length === 0) return null;
  return (
    <div className="pv">
      {groups.map((g, gi) => (
        <PlateGroup key={gi} g={g} t={t} />
      ))}
    </div>
  );
}

function PlateGroup({ g, t }: { g: ReturnType<typeof compareOf>[number]; t: (en: string, hi: string) => string }) {
  return (
    <>
      <div className="pv-l">
        <span className="pv-i">
          <Pictogram name="plate" label={t('Plate', 'प्लेट')} />
        </span>
        {g.model ? <span className="fig">{g.model}</span> : null}
      </div>
      <div className="pv-c1">
        <Chars text={g.text} diff={g.diff} hidden={g.hidden} />
      </div>
      {g.lines.length > 0 ? (
        <div className="pv-c1 pv-t">
          <Compare n={[...g.text].length} diff={g.diff} hidden={g.hidden} />
        </div>
      ) : null}
      {g.lines.map((l, li) => (
        <LineRows key={li} l={l} t={t} />
      ))}
    </>
  );
}

function LineRows({ l, t }: { l: ReturnType<typeof compareOf>[number]['lines'][number]; t: (en: string, hi: string) => string }) {
  return (
    <>
      <div className="pv-l">
        <span className="pv-i">
          <Pictogram name="order" label={t('Order line', 'ऑर्डर लाइन')} />
        </span>
        <span className="fig">{l.order}</span>
        {l.line !== undefined ? <span className="fig">{t(`line ${l.line}`, `लाइन ${l.line}`)}</span> : null}
      </div>
      <div className="pv-c1">
        <Chars text={l.text} diff={l.diff} />
      </div>
      {l.match !== undefined ? (
        <div className="pv-e">
          <EndMark match={l.match} />
        </div>
      ) : null}
    </>
  );
}
