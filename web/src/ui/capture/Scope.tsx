import { SCOPES, type Scope } from '../../../../shared/check/marks';
import type { Project } from '../../../../shared/types';
import { useT } from '../../lib/i18n';
import { CAP, floorName, scopeName, tell } from './words';
import './scope.css';

/** "What to check" and "Floor": the two pickers, one to a line so "Everything in view" is never clipped. */
export function ScopeFields(props: { project: Project; scope: Scope; storey: number | 'all'; onScope: (s: Scope) => void; onStorey: (s: number | 'all') => void; disabled?: boolean; id?: string }) {
  const { project, scope, storey, onScope, onStorey, disabled, id } = props;
  const { t, lang } = useT();
  const storeys = [...new Set(project.elements.map((e) => e.storey))].sort((a, b) => a - b);
  return (
    <div className="scope-fields" id={id}>
      <label className="fldl">
        <span className="lab">{tell(t, CAP.whatToCheck)}</span>
        <select className="fld" value={scope.id} disabled={disabled} onChange={(e) => onScope(SCOPES.find((s) => s.id === e.target.value) ?? scope)}>
          {SCOPES.map((s) => (
            <option key={s.id} value={s.id}>
              {scopeName(s, t)}
            </option>
          ))}
        </select>
      </label>
      <label className="fldl">
        <span className="lab">{tell(t, CAP.floor)}</span>
        <select className="fld" value={String(storey)} disabled={disabled} onChange={(e) => onStorey(e.target.value === 'all' ? 'all' : Number(e.target.value))}>
          <option value="all">{tell(t, CAP.allFloorsOption)}</option>
          {storeys.map((s) => (
            <option key={s} value={s}>
              {floorName(s, lang, t).replace(/^./, (c) => c.toUpperCase())}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
