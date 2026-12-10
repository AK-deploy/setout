/**
 * The five colours, one job each. The same five values as web/src/styles/tokens.css. This is the only .ts or .tsx
 * file under web/src/ui that may write a colour: SVG attributes and canvas code take the colour from here.
 */

/** The ground of every reading surface, and the light part of a ring. */
export const PAPER = '#ffffff';
/** Text, drawing lines on paper, the casing of a line on a picture, and the band where a person acts. */
export const INK = '#111111';
/** A person must look here. */
export const PEN = '#a50e1a';
/** The design line on a picture and its swatch, always inside ink. */
export const MAGENTA = '#e6007e';
/** What is not the sheet: the table a floor sheet lies on, the desk round a laptop sheet. Never under small text other than ink. */
export const BOARD = '#e8e4da';
