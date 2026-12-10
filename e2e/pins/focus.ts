/**
 * The selectors that the focus test, the greyscale test and the accessibility test need and the shared pins do not hold. No word is
 * new here: the tests use the outcome words, the language names and the shared words that `e2e/words.ts` already pins, so `W` is
 * empty on purpose.
 *
 * The finished code is followed where the task as first written differs from it:
 *  - The ring is one rule of `web/src/styles/system.css`: `:focus-visible { outline: var(--w2) solid var(--ink); outline-offset: 3px;
 *    box-shadow: 0 0 0 3px var(--paper); }` (2.5 px). An inked key draws it in paper over a 6 px ink shadow. Anything flush with the
 *    sheet's edge or a cell inside a strip (`strips` below) draws it inside, in the control's own text colour (`outline: var(--w2)
 *    solid currentColor`, offset -8 or -6). A few families set their own offset or the heavy 4 px line in their own sheet (a figure,
 *    a field, a bay button, a column); the test holds the width, the colour and the polarity of every ring, not one offset.
 *  - A picture that is a link (`.pic`) draws no outline: `.pic:focus-visible::after` is an inside line, a paper line beside an
 *    ink one, 6 px from the edge. A plate on a picture (`a.pu-plate`) draws no outline either: its 48 px hit area (`.pu-hit`) fills
 *    ink with a paper edge (`rings.css`), so it is held on those two paints, not on pixels beside a ring.
 *  - A plate of the three kinds stands in the list of the hard result: the solid `plate--nb` of a row that is not built, the broken
 *    `plate--cj` of a row that cannot be judged and the ink-edged `plate--ok` of the pass at low confidence, which needs a person
 *    and so is listed (`needsPerson` of shared/findings.ts). No seen-built fold and no strip holds a plate, so none is taken from
 *    there, and no class is put on a plate by the test.
 *  - While the language block stands, the page behind it is `div.has-s0[inert]` (`web/src/App.tsx`).
 */
import type { Pin } from '../words';

export const W = {} as const satisfies Record<string, Pin>;

export const S = {
  /** A number plate drawn on a picture: a link inside the picture's SVG. */
  picturePlate: 'a.pu-plate',
  /** The solid red plate of a row of the result: Not built (and Out of position, Differs from the drawing). */
  redRowPlate: '.frow .plate--nb',
  /** The plate with the broken red edge of a row of the result: Cannot judge. */
  cannotRowPlate: '.frow .plate--cj',
  /** The ink-edged plate of a row of the result: a pass at low confidence, not one struck as a false alarm. */
  plainRowPlate: '.frow .plate--ok:not(.is-off)',
  /** What touches the sheet's edge or is a strip of cells: a control inside any of these draws its ring inside, in its own text colour. */
  strips: 'footer.tb, .cut, .staff, .cells, .s0-block',
  /** The page behind the language block while it stands. */
  behindBlock: '.has-s0[inert]',
} as const;
