import type { Pin } from '../words';

/**
 * What only the two layout files need (layout.e2e.ts, reflow.e2e.ts): the parts of the foot band that the settled points name.
 * The shell, the frames and the foot band itself (`SEL.foot`, `SEL.footTwo`, `SEL.footStack`, `SEL.phone`, `SEL.wide`) are in
 * e2e/selectors.ts. No word is new here: the layout tests read no sentence, they measure.
 */
export const W = {} as const satisfies Record<string, Pin>;

export const S = {
  /** The main control of the foot band: the white `.btn` that is not the outlined one (web/src/ui/kit/FootBand.tsx, system.css). */
  footMain: 'footer.foot .btn:not(.btn--alt)',
  /** The outlined control of the foot band, on the left of the main one when the two stand side by side (system.css `.foot-two`). */
  footAlt: 'footer.foot .btn--alt',
} as const;
