import { useT } from '../../lib/i18n';
import { floorName } from './element';
import './shell.css';

/** All, then one button per floor that has something on it. Not shown when the project has one floor only. */
export function FloorControl(props: { floors: readonly number[]; value: number | 'all'; onChange: (value: number | 'all') => void }) {
  const { floors, value, onChange } = props;
  const { t } = useT();
  if (floors.length < 2) return null;
  return (
    <div className="sh-segwrap">
      <div className="sh-seg" role="group" aria-label={t('Floor', 'मंज़िल')}>
        <button type="button" aria-pressed={value === 'all'} onClick={() => onChange('all')}>
          {t('All', 'सभी')}
        </button>
        {floors.map((floor) => (
          <button key={floor} type="button" aria-pressed={value === floor} onClick={() => onChange(floor)}>
            {floorName(floor)}
          </button>
        ))}
      </div>
    </div>
  );
}
