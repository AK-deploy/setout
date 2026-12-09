/**
 * The selectors that the focus test and the greyscale test need and the shared pins do not hold. No word is new here: both tests
 * use the outcome words and the not-assessed sentence that the shared pins and `pins/result.ts` already pin, so `W` is empty on
 * purpose.
 *
 * The finished code is followed where the task as first written differs from it:
 *  - A plate on a picture is the link `a.pu-plate` inside the picture's SVG (`web/src/ui/draw/RingLayer.tsx`). `draw.css` draws
 *    nothing of its own on focus: the plate takes the one ring of `system.css`, `:focus-visible { outline: 3px solid var(--ink);
 *    outline-offset: 2px; }`, round the link's box (its 48 px hit area). There is no white line beside it, so the ring is held
 *    against the pixels of the picture next to it, not against a colour the CSS names.
 *  - The plain numeral (`.plate--plain`) is drawn by no production page of the hard case: a row of the result lists only what
 *    needs a person, and the one page that shows all three plates side by side is the parts page, which exists in development only.
 *    The greyscale test therefore makes the plain plate with the product's own class, beside the two real ones.
 */
import type { Pin } from '../words';

export const W = {} as const satisfies Record<string, Pin>;

export const S = {
  /** A number plate drawn on a picture: a link inside the picture's SVG. */
  picturePlate: 'a.pu-plate',
  /** The red plate of a row of the result: neither the dashed "Cannot judge" plate nor the plain numeral. */
  redRowPlate: '.row .plate:not(.plate--cannot):not(.plate--plain)',
  /** The dashed "Cannot judge" plate of a row of the result. */
  cannotRowPlate: '.row .plate--cannot',
  /** The class of the plain numeral, which the test puts into the page itself (see above). */
  plainClass: 'plate plate--plain',
} as const;
