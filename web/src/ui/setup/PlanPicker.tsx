import type { KeyboardEvent } from 'react';
import type { AnchorPlacement } from '../../../../shared/api';
import { fill } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { cx } from '../kit/cx';
import { FACE_ORDER, MAX_SHEETS, PLACEMENT_OF, SHEET_HEIGHTS_M, planGeometry } from './plan';
import { FACE_WORDS, PLAN_WORDS } from './words';
import './project.css';

export interface PlanPickerProps {
  gridX: readonly number[];
  gridZ: readonly number[];
  anchors: readonly AnchorPlacement[];
  maxWidth?: number;
  onToggle: (node: string) => void;
}

/** A flat plan of the bays. Pressing a column puts the next QR sheet on it; pressing it again takes the sheet off. */
export function PlanPicker({ gridX, gridZ, anchors, maxWidth, onToggle }: PlanPickerProps) {
  const { t } = useT();
  const g = planGeometry(
    gridX,
    gridZ,
    anchors.map((a) => a.node),
    maxWidth,
  );
  const press = (grid: string) => (e: KeyboardEvent) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    onToggle(grid);
  };
  return (
    <div className="pj-planwrap">
      <svg className="pj-plan" width={g.width} height={g.height} viewBox={`0 0 ${g.width} ${g.height}`} role="group" aria-label={t(...PLAN_WORDS.planAria)}>
        {g.gridLines.map((l) => (
          <line key={`g${l.x1}-${l.y1}`} className="pj-grid" x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} />
        ))}
        {g.rules.map((l) => (
          <line key={`r${l.x1}-${l.y1}`} className="pj-rule" x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} />
        ))}
        {g.ticks.map((p) => (
          <line key={`t${p.x}-${p.y}`} className="pj-rule" x1={p.x - 4} y1={p.y + 4} x2={p.x + 4} y2={p.y - 4} />
        ))}
        {g.bubbles.map((b) => (
          <g key={`b${b.x}-${b.y}`}>
            <circle className="pj-bubble" cx={b.x} cy={b.y} r={13} />
            <text x={b.x} y={b.y + 5.5} textAnchor="middle" fontWeight={600}>
              {b.name}
            </text>
          </g>
        ))}
        {g.bays.map((b) => (
          <text key={`m${b.x}-${b.y}`} x={b.turned ? undefined : b.x} y={b.turned ? undefined : b.y} transform={b.turned ? `translate(${b.x} ${b.y}) rotate(-90)` : undefined} textAnchor="middle">
            {b.text}
          </text>
        ))}
        {g.columns.map((c) => (
          <g
            key={c.grid}
            className="pj-col"
            role="button"
            tabIndex={0}
            data-grid={c.grid}
            aria-pressed={c.sheet !== undefined}
            aria-label={fill(t(...PLAN_WORDS.column), { grid: c.grid })}
            onClick={() => onToggle(c.grid)}
            onKeyDown={press(c.grid)}
          >
            <rect className="pj-hit" x={c.cx - 24} y={c.cy - 24} width={48} height={48} />
            <rect className={cx('pj-box', c.sheet !== undefined && 'pj-box--on')} x={c.cx - 8} y={c.cy - 14} width={16} height={28} />
            {c.sheet !== undefined && (
              <text className="pj-sheet-n" x={c.labelSide === 'end' ? c.cx - 16 : c.cx + 16} y={c.cy + 32} textAnchor={c.labelSide === 'end' ? 'end' : undefined}>
                P{c.sheet}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}

const heightText = (h: number): string => `${Number.isInteger(h) ? h.toFixed(1) : String(h)} m`;

/** One row for every sheet: its number, its column, and the face and height it stands at. */
export function SheetRows({ anchors, onChange }: { anchors: readonly AnchorPlacement[]; onChange: (index: number, patch: Partial<AnchorPlacement>) => void }) {
  const { t } = useT();
  return (
    <div className="pj-sheets">
      {anchors.map((a, i) => {
        const own = !SHEET_HEIGHTS_M.some((h) => h === a.height);
        return (
          <div className="pj-sheet" key={`${a.node}-${i}`}>
            <b>P{i + 1}</b>
            <span>{fill(t(...PLAN_WORDS.column), { grid: a.node })}</span>
            <label>
              {t(...PLAN_WORDS.face)}
              <select value={a.face} onChange={(e) => onChange(i, { face: e.target.value as AnchorPlacement['face'] })}>
                {FACE_ORDER.map((word) => (
                  <option key={word} value={PLACEMENT_OF[word]}>
                    {t(...FACE_WORDS[word])}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t(...PLAN_WORDS.height)}
              <select value={String(a.height)} onChange={(e) => onChange(i, { height: Number(e.target.value) })}>
                {own && <option value={String(a.height)}>{heightText(a.height)}</option>}
                {SHEET_HEIGHTS_M.map((h) => (
                  <option key={h} value={String(h)}>
                    {heightText(h)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        );
      })}
      {anchors.length === 0 && <p className="pj-none">{t(...PLAN_WORDS.press)}</p>}
      {anchors.length >= MAX_SHEETS && <p className="q">{t(...PLAN_WORDS.eight)}</p>}
    </div>
  );
}
