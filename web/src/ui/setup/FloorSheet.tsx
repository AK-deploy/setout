import type { Anchor, Project } from '../../../../shared/types';
import { floorSheetPrint } from '../../../../shared/place/sheet';
import { plain } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { QrCode } from '../QrCode';
import './print.css';

/**
 * The floor sheet: A4 landscape, one drawing unit one millimetre. Every number is `floorSheetPrint`'s; nothing is
 * worked out here. It holds the room outline, the grid lines, each pad with its id, the code where the place code
 * expects it and the captions, and nothing else.
 */
export function FloorSheet({ project, anchor, link }: { project: Project; anchor: Anchor; link: string }) {
  const { t } = useT();
  const p = floorSheetPrint(project, anchor);
  return (
    <section className="a4 a4--land fs" data-sheet={anchor.id} aria-label={plain(anchor.label)}>
      <svg className="fs-drawing" width="297mm" height="210mm" viewBox="0 0 297 210">
        <text className="fs-mark" x={p.outline.x} y={p.outline.y - 3} fontSize="8">
          {anchor.id}
        </text>
        <text className="fs-text" x={p.outline.x + 6 + anchor.id.length * 5.4} y={p.outline.y - 3} fontSize="3.2">
          {p.captions.map((c, i) => (
            <tspan key={c.en} dx={i === 0 ? undefined : 8}>
              {c.en} <tspan lang="hi">{c.hi}</tspan>
            </tspan>
          ))}
        </text>
        <rect className="fs-outline" x={p.outline.x} y={p.outline.y} width={p.outline.width} height={p.outline.height} />
        {p.gridLines.map((l) => (
          <line key={`${l.x1},${l.y1},${l.x2},${l.y2}`} className="fs-grid" x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} />
        ))}
        {p.pads.map((pad) => (
          <g key={pad.id}>
            <rect className="fs-pad" x={pad.rect.x} y={pad.rect.y} width={pad.rect.width} height={pad.rect.height} />
            <text className="fs-text" x={pad.tagAt[0]} y={pad.tagAt[1]} fontSize="3.5">
              {pad.id}
            </text>
          </g>
        ))}
      </svg>
      <div className="fs-code" style={{ left: `${p.code.x}mm`, top: `${p.code.y}mm`, width: `${p.code.width}mm`, height: `${p.code.height}mm` }}>
        <QrCode text={link} label={t(`QR code, ${p.code.width} mm`, `QR कोड, ${p.code.width} mm`)} />
      </div>
    </section>
  );
}
