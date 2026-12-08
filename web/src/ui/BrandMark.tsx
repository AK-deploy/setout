/**
 * The brand mark: a column section (a square with four rebar dots) inside a grid bubble, the circle a structural
 * drawing puts around a grid line. It draws in currentColor, so it is ink on the paper and white on ink, and it
 * carries no second colour (the accent is for the one thing to do now, docs/DESIGN.md 3.1).
 */
export function BrandMark({ size = 30 }: { size?: number }) {
  return (
    <svg className="brand-mark" viewBox="0 0 32 32" width={size} height={size} aria-hidden="true" focusable="false">
      <circle cx="16" cy="16" r="14.2" fill="none" stroke="currentColor" strokeWidth="2.4" />
      <rect x="9.5" y="9.5" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.4" />
      <g fill="currentColor">
        <circle cx="12.7" cy="12.7" r="1.35" />
        <circle cx="19.3" cy="12.7" r="1.35" />
        <circle cx="12.7" cy="19.3" r="1.35" />
        <circle cx="19.3" cy="19.3" r="1.35" />
      </g>
    </svg>
  );
}
