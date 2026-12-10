import { storeyName } from '../../../../shared/types';
import { whereText } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { level, Staff, type StaffCell } from '../kit';
import { floorName } from './element';

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** The floor switch of the model: a levelling staff, the highest floor on top with its true level, All at the foot. Not shown when the model has one floor only. */
export function FloorStaff(props: { floors: readonly number[]; levels: readonly number[]; value: number | 'all'; onChange: (value: number | 'all') => void }) {
  const { floors, levels, value, onChange } = props;
  const { t } = useT();
  if (floors.length < 2) return null;
  const cells: StaffCell<number | 'all'>[] = [...floors]
    .sort((a, b) => b - a)
    .map((floor) => {
      const lv = typeof levels[floor] === 'number' ? level(levels[floor]) : undefined;
      const en = cap(storeyName(floor));
      const hi = whereText(storeyName(floor), 'hi');
      return {
        value: floor,
        mark: floorName(floor),
        ...(lv ? { level: lv } : {}),
        name: lv ? t(`${en}, level ${lv}`, `${hi}, लेवल ${lv}`) : t(en, hi),
      };
    });
  cells.push({ value: 'all', mark: t('All', 'सब'), name: t('All floors', 'सभी मंज़िलें'), word: true });
  return <Staff<number | 'all'> edge label={t('Floor', 'मंज़िल')} cells={cells} value={value} onChange={onChange} />;
}
