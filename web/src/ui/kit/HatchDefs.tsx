import { INK, PAPER, PEN } from './colours';

/** The five fills a drawing uses: `fill={HATCH.concrete}`. The patterns are defined once per sheet by HatchDefs. */
export const HATCH = {
  brick: 'url(#h-brick)',
  concrete: 'url(#h-conc)',
  earth: 'url(#h-earth)',
  pen: 'url(#h-pen)',
  setAside: 'url(#h-set)',
} as const;

/** The five hatch patterns, drawn once in a sheet, at no size, so any drawing in the sheet can fill with them. */
export function HatchDefs() {
  return (
    <svg className="hatch-defs" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        <pattern id="h-brick" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="6" height="6" fill={PAPER} />
          <line x1="0" y1="0" x2="0" y2="6" stroke={INK} strokeWidth="1.5" />
        </pattern>
        <pattern id="h-conc" width="20" height="20" patternUnits="userSpaceOnUse">
          <rect width="20" height="20" fill={PAPER} />
          <circle fill={INK} cx="3" cy="4" r="1" />
          <circle fill={INK} cx="13" cy="8" r="1" />
          <circle fill={INK} cx="7" cy="16" r="1" />
          <circle fill={INK} cx="17" cy="17" r="1" />
          <path fill="none" stroke={INK} strokeWidth="1.5" d="M14 1.500l3 1-2 2zM2 9.500l3 1-2.500 2z" />
        </pattern>
        <pattern id="h-earth" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="10" stroke={INK} strokeWidth="1.5" />
        </pattern>
        <pattern id="h-pen" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="6" stroke={PEN} strokeWidth="2" />
        </pattern>
        <pattern id="h-set" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="7" height="7" fill={PAPER} />
          <line x1="0" y1="0" x2="0" y2="7" stroke={INK} strokeWidth="1.5" />
        </pattern>
      </defs>
    </svg>
  );
}
